import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { featureLinksOf } from "../featureLinks.ts";
import { featurePlacesOf } from "../featurePlaces.ts";
import { linkedFeatureOf, type SameLabel } from "../linkedFeature.ts";
import { readStoriesFile } from "../storiesFile.ts";
import { storybookStepsOfFiles } from "../supportSteps.ts";
import { csfIndexers } from "./csfIndexer.ts";
import { asLines } from "./located.ts";

let root: string;

/** Writes `files` (paths from the root) under the root. */
const write = (files: Record<string, string>) => {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
};

const stepsFile = [
  `import { Given } from "@cucumber/cucumber";`,
  `Given("the {storybook:story} story", (story: string) => {});`,
  `Given("the unmounted {storybook:storyUnmounted} story", (story: string) => {});`,
  `Given("the stories of {storybook:storiesFile}", (file: string) => {});`,
].join("\n");

const buttonStories = [
  `export default { title: "Button" };`,
  "export const Primary = {};",
  "export const Secondary = {};",
].join("\n");

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "linked-feature-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** What stops a linked feature (none: it's linked). */
const errorsOf = (linked: Awaited<ReturnType<typeof linkedOf>>) =>
  "errors" in linked ? linked.errors : [];

/** A linked feature's link (one that's stopped: its errors thrown). */
const linkOf = (linked: Awaited<ReturnType<typeof linkedOf>>) => {
  if ("errors" in linked) {
    throw new Error(linked.errors.map(({ message }) => message).join("\n"));
  }
  return linked;
};

/**
 * Feature file `uri` (its content written), linked; `autoTitle`, Storybook's automatic title of
 * its stories file (`false`: no `stories` pattern matches it, no title, written or not);
 * `sameLabel`, the other features on its stories file whose labels give its label's id (here
 * "Its label").
 */
const linkedOf = async (
  uri: string,
  lines: string[],
  autoTitle: string | false = "Auto",
  sameLabel: Omit<SameLabel, "column">[] = [],
) => {
  write({ [uri]: lines.join("\n") });
  const { gherkin } = planOf(lines.join("\n"), uri);
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  const steps = await storybookStepsOfFiles([
    path.join(root, "steps/stories.ts"),
  ]);
  const linked = await linkedFeatureOf({
    featureLine: gherkin.document.feature?.location.line ?? 1,
    places: featurePlacesOf(path.join(root, uri), gherkin.document),
    root,
    linked: featureLinksOf({
      feature: path.join(root, uri),
      uri,
      root,
      steps,
      ...gherkin,
    }),
    stepErrors: steps.errors,
    label: "Its label",
    sameLabel: sameLabel.map((other) => ({ ...other, column: 1 })),
    // A written title as written (no `titlePrefix` here), else `autoTitle`; unlisted: none.
    titleOf: (_, userTitle) =>
      Promise.resolve(
        autoTitle === false ? undefined : (userTitle ?? autoTitle),
      ),
    storiesOf: async (file) => await readStoriesFile(file, csfIndexers),
  });
  // Its errors' places as lines (`./located.ts`).
  return "errors" in linked
    ? { errors: linked.errors.map(asLines(root)) }
    : linked;
};

describe("a feature file, linked to its stories file", () => {
  test("its stories file, its stories, the scenarios that run on them", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": buttonStories,
    });
    const linked = linkOf(
      await linkedOf("features/button.feature", [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "src/Button.stories.ts"',
        "  Scenario: Secondary",
        '    Given the "Secondary" story',
        "  Scenario: Primary",
        '    Given the "Primary" story',
      ]),
    );
    expect(linked.storiesFile).toBe(path.join(root, "src/Button.stories.ts"));
    expect(linked.stories.exports).toEqual(["Primary", "Secondary"]);
    // The title written in the stories file, whatever Storybook's automatic one would be.
    expect(linked.title).toBe("Button");
    expect(
      linked.links.map(({ name, exportName }) => [name, exportName]),
    ).toEqual([
      ["Secondary", "Secondary"],
      ["Primary", "Primary"],
    ]);
  });

  test("a stories file that writes no title: Storybook's automatic one; one no `stories` pattern matches (a title written or not): the feature's error, at its stories file step", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Card.stories.ts": "export default {};\nexport const Plain = {};\n",
    });
    const card = [
      "Feature: Card",
      "  Background:",
      '    Given the stories of "./Card.stories.ts"',
      "  Scenario: A",
      '    Given the "Plain" story',
    ];
    const listed = await linkedOf("src/Card.feature", card, "parts/Card");
    expect(linkOf(listed).title).toBe("parts/Card");
    const unlisted = await linkedOf("src/Card.feature", card, false);
    const notListed = {
      message:
        "src/Card.stories.ts isn't one of Storybook's stories, match it with a pattern in Storybook's \"stories\"",
      at: ["src/Card.feature:3"],
    };
    expect(errorsOf(unlisted)).toEqual([notListed]);
    // A title of its own changes nothing.
    write({
      "src/Card.stories.ts":
        'export default { title: "Card" };\nexport const Plain = {};\n',
    });
    expect(errorsOf(await linkedOf("src/Card.feature", card, false))).toEqual([
      notListed,
    ]);
    const named = await linkedOf(
      "features/card.feature",
      [
        "Feature: Card",
        "  Scenario: A",
        '    Given the stories of "src/Card.stories.ts"',
        '    Given the "Plan" story',
      ],
      false,
    );
    // Every error of its links, the title's among them.
    expect(errorsOf(named)).toEqual([
      { ...notListed, at: ["features/card.feature:3"] },
      {
        message: 'src/Card.stories.ts has no story "Plan" (it has Plain)',
        at: ["features/card.feature:4"],
      },
    ]);
  });

  test("no stories file: its links' errors say why (none named, or one that doesn't exist)", async () => {
    write({
      "steps/stories.ts": stepsFile,
      // Next to it, but not named: not its stories file.
      "features/plain.stories.ts": buttonStories,
    });
    expect(
      await linkedOf("features/plain.feature", [
        "Feature: Plain",
        "  Scenario: A",
        '    Given the "Primary" story',
      ]),
    ).toEqual({
      errors: [
        {
          message:
            "the feature names no stories file, add a stories file step to its Background",
          at: ["features/plain.feature:1"],
        },
      ],
    });
    expect(
      await linkedOf("features/plain.feature", [
        "Feature: Plain",
        "  Scenario: A",
        '    Given the stories of "src/Gone.stories.ts"',
        '    And the "Primary" story',
      ]),
    ).toEqual({
      errors: [
        {
          message:
            'the stories file "src/Gone.stories.ts" doesn\'t exist (looked for src/Gone.stories.ts)',
          at: ["features/plain.feature:3"],
        },
      ],
    });
  });

  test("a Storybook step with an error of its own: that alone, the feature's links can't be read without it", async () => {
    write({
      "steps/stories.ts": stepsFile.replace(
        "{storybook:storiesFile}",
        "{storybook:storiesFile} {storybook:story}",
      ),
      "src/Button.stories.ts": buttonStories,
    });
    const linked = await linkedOf("features/button.feature", [
      "Feature: Button",
      "  Background:",
      '    Given the stories of "src/Button.stories.ts"',
      "  Scenario: A",
      '    Given the "Primary" story',
    ]);
    expect(linked).toMatchObject({
      errors: [
        { message: expect.stringContaining("has 2 placeholders") as string },
      ],
    });
  });

  test("another feature on its stories file with its label: an error, after its links' own, the id named", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": buttonStories,
    });
    const others = [
      {
        file: path.join(root, "features/other.feature"),
        label: "Its label",
        line: 1,
      },
    ];
    expect(
      await linkedOf(
        "src/Button.feature",
        [
          "Feature: Button",
          "  Background:",
          '    Given the stories of "./Button.stories.ts"',
          "  Scenario: A",
          '    Given the "Primry" story',
        ],
        undefined,
        others,
      ),
    ).toEqual({
      errors: [
        {
          message:
            'src/Button.stories.ts has no story "Primry" (it has Primary, Secondary)',
          at: ["src/Button.feature:5"],
        },
        {
          message:
            'src/Button.stories.ts already has a feature named "Its label", rename one of them (story id "button-its-label")',
          at: ["features/other.feature:1", "src/Button.feature:1"],
        },
      ],
    });
  });

  test("another feature on its stories file whose label differs in case or punctuation only: an error, its label and the id named", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": buttonStories,
    });
    const others = [
      {
        file: path.join(root, "features/other.feature"),
        label: "its label!",
        line: 1,
      },
    ];
    expect(
      await linkedOf(
        "src/Button.feature",
        [
          "Feature: Button",
          "  Background:",
          '    Given the stories of "./Button.stories.ts"',
          "  Scenario: A",
          '    Given the "Primary" story',
        ],
        undefined,
        others,
      ),
    ).toEqual({
      errors: [
        {
          message: `src/Button.stories.ts already has a feature named "its label!", rename one of them (story id "button-its-label", Storybook's ids ignore case and punctuation)`,
          at: ["features/other.feature:1", "src/Button.feature:1"],
        },
      ],
    });
  });

  test("a story the stories file doesn't have: an error, its stories listed", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": buttonStories,
    });
    const linked = await linkedOf("src/Button.feature", [
      "Feature: Button",
      "  Background:",
      '    Given the stories of "./Button.stories.ts"',
      "  Scenario: Clicking",
      '    Given the "Primry" story',
      "  Scenario: Secondary",
      '    Given the "Secondary" story',
    ]);
    expect(errorsOf(linked)).toEqual([
      {
        message:
          'src/Button.stories.ts has no story "Primry" (it has Primary, Secondary)',
        at: ["src/Button.feature:5"],
      },
    ]);
  });

  test("two stories file steps in one feature file: an error", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": buttonStories,
      "src/Input.stories.ts": buttonStories,
    });
    const linked = await linkedOf("features/forms.feature", [
      "Feature: Forms",
      "  Rule: Button",
      "    Background:",
      '      Given the stories of "src/Button.stories.ts"',
      "    Scenario: A",
      '      Given the "Primary" story',
      "  Rule: Input",
      "    Background:",
      '      Given the stories of "src/Input.stories.ts"',
      "    Scenario: B",
      '      Given the "Primary" story',
    ]);
    expect(errorsOf(linked)).toEqual([
      {
        message:
          "the feature has 2 stories file steps, keep one, in its Background",
        at: ["features/forms.feature:4", "features/forms.feature:9"],
      },
    ]);
  });

  test("a stories file in CSF factories: its stories, its tests left out, its meta's title", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.stories.ts": [
        `import preview from "../.storybook/preview";`,
        `const meta = preview.meta({ title: "Factory/Button", tags: ["meta"] });`,
        `export const Primary = meta.story({ tags: ["own"] });`,
        `Primary.test("renders", async () => {});`,
      ].join("\n"),
    });
    const linked = linkOf(
      await linkedOf("src/Button.feature", [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "./Button.stories.ts"',
        "  Scenario: A",
        '    Given the "Primary" story',
      ]),
    );
    expect(linked.title).toBe("Factory/Button");
    expect(linked.stories).toEqual({
      exports: ["Primary"],
      title: "Factory/Button",
      metaTags: ["meta"],
      tags: { Primary: ["own"] },
    });
  });

  test("a stories file step naming a file that isn't one (a component, a folder): the feature's error, at the step", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Button.tsx": "export const Button = () => null;\n",
    });
    const component = errorsOf(
      await linkedOf("features/component.feature", [
        "Feature: Component",
        "  Scenario: A",
        '    Given the stories of "src/Button.tsx"',
        '    Given the "Primary" story',
      ]),
    );
    // No indexer of Storybook's takes a component (Storybook's CSF indexer: `*.stories.*` alone).
    expect(component).toEqual([
      {
        message: `the stories file "src/Button.tsx" can't be read`,
        at: ["features/component.feature:3"],
        cause: expect.objectContaining({
          message: expect.stringMatching(
            /^no indexer of Storybook's takes .*src\/Button\.tsx$/,
          ) as string,
          stack: "",
        }) as Error,
      },
    ]);
    const folder = errorsOf(
      await linkedOf("features/folder.feature", [
        "Feature: Folder",
        "  Scenario: A",
        '    Given the stories of "src"',
        '    And the "Primary" story',
      ]),
    );
    expect(folder).toEqual([
      {
        message: `the stories file "src" can't be read`,
        at: ["features/folder.feature:3"],
        cause: expect.objectContaining({ code: "EISDIR", stack: "" }) as Error,
      },
    ]);
  });

  test("its stories file, broken (no default export): the feature's error", async () => {
    write({
      "steps/stories.ts": stepsFile,
      "src/Card.stories.ts": "export const Primary = {};\n",
    });
    const errors = errorsOf(
      await linkedOf("src/Card.feature", [
        "Feature: Card",
        "  Background:",
        '    Given the stories of "./Card.stories.ts"',
        "  Scenario: A",
        '    Given the "Primary" story',
      ]),
    );
    expect(errors).toEqual([
      {
        message: `the stories file "./Card.stories.ts" can't be read`,
        at: ["src/Card.feature:3"],
        cause: expect.objectContaining({
          message: expect.stringContaining(
            "CSF: missing default export",
          ) as string,
          stack: "",
        }) as Error,
      },
    ]);
  });
});
