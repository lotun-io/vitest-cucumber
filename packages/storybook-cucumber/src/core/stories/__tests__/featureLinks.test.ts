import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { featureLinksOf } from "../featureLinks.ts";
import { scanSupportCode, storybookStepsOf } from "../storybookSteps.ts";
import { asLines } from "./located.ts";

const steps = storybookStepsOf([
  scanSupportCode(
    [
      `import { Given } from "@cucumber/cucumber";`,
      `Given("the {storybook:story} story", (story: string) => {});`,
      `Given("the unmounted {storybook:storyUnmounted} story", (story: string) => {});`,
      `Given("the stories of {storybook:storiesFile}", (file: string) => {});`,
    ].join("\n"),
    "/steps.ts",
  ),
]);

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "feature-links-"));
  mkdirSync(path.join(root, "src"));
  mkdirSync(path.join(root, "features"));
  writeFileSync(path.join(root, "src/Button.stories.tsx"), "");
  writeFileSync(path.join(root, "src/Input.stories.ts"), "");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The links of feature file `uri` (from the root), `lines` its Gherkin, by the Storybook steps `by`. */
const linksOf = (uri: string, lines: string[], by = steps) => {
  const content = lines.join("\n");
  const feature = path.join(root, uri);
  const { gherkin } = planOf(content, uri);
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  // Its places aside (the feature's: `featurePlaces.test.ts`).
  const { places: _places, ...links } = featureLinksOf({
    feature,
    uri,
    root,
    steps: by,
    ...gherkin,
  });
  // Its errors' places as lines (`./located.ts`).
  return { ...links, errors: links.errors.map(asLines(root)) };
};

describe("a feature's scenarios, linked to stories", () => {
  test("its Background names its stories file: each scenario's story, unmounted or not; an Outline row's each", () => {
    const { named, storiesFile, storiesLine, links, errors } = linksOf(
      "src/Button.feature",
      [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "./Button.stories.tsx"',
        "  Scenario: Clicking",
        '    Given the "Primary" story',
        "  Scenario: Mounting",
        '    Given the unmounted "Primary" story',
        "  @smoke",
        "  Scenario Outline: Kinds",
        '    Given the "<story>" story',
        "    Examples:",
        "      | story     |",
        "      | Primary   |",
        "      | Secondary |",
      ],
    );
    expect(errors).toEqual([]);
    expect(storiesFile).toBe(path.join(root, "src/Button.stories.tsx"));
    expect(named).toBe(storiesFile);
    expect(storiesLine).toBe(3);
    const link = { unmounted: false };
    expect(links).toEqual([
      {
        ...link,
        line: 4,
        name: "Clicking",
        tags: [],
        exportName: "Primary",
        storyLine: 5,
      },
      {
        ...link,
        line: 6,
        name: "Mounting",
        tags: [],
        exportName: "Primary",
        unmounted: true,
        storyLine: 7,
      },
      {
        ...link,
        line: 13,
        name: "Kinds",
        tags: ["@smoke"],
        exportName: "Primary",
        storyLine: 10,
      },
      {
        ...link,
        line: 14,
        name: "Kinds",
        tags: ["@smoke"],
        exportName: "Secondary",
        storyLine: 10,
      },
    ]);
  });

  test("from the root or the feature's folder; the story in the Background too, each scenario on it", () => {
    const button = linksOf("features/button.feature", [
      "Feature: Button",
      "  Background:",
      '    Given the stories of "src/Button.stories.tsx"',
      '    And the "Primary" story',
      "  Scenario: Clicking",
      "    When I click",
      "  Scenario: Hovering",
      "    When I hover",
    ]);
    expect(button.errors).toEqual([]);
    expect(button.storiesFile).toBe(path.join(root, "src/Button.stories.tsx"));
    expect(button.links).toMatchObject([
      { line: 5, exportName: "Primary", storyLine: 4 },
      { line: 7, exportName: "Primary", storyLine: 4 },
    ]);
    const input = linksOf("features/input.feature", [
      "Feature: Input",
      "  Scenario: Typing",
      '    Given the stories of "../src/Input.stories.ts"',
      '    And the "Filled" story',
    ]);
    expect(input.errors).toEqual([]);
    expect(input.storiesFile).toBe(path.join(root, "src/Input.stories.ts"));
  });

  test("a story, mounted or not (an Outline's rows on two stories)", () => {
    const { links, errors } = linksOf("src/Button.feature", [
      "Feature: Button",
      "  Background:",
      '    Given the stories of "./Button.stories.tsx"',
      "  Scenario Outline: Sizes",
      '    Given the "<story>" story',
      "    Examples:",
      "      | story |",
      "      | Small |",
      "      | Large |",
      "  Scenario: Mounting",
      '    Given the unmounted "Small" story',
    ]);
    expect(errors).toEqual([]);
    const link = { tags: [] };
    expect(links).toEqual([
      {
        ...link,
        line: 8,
        name: "Sizes",
        unmounted: false,
        exportName: "Small",
        storyLine: 5,
      },
      {
        ...link,
        line: 9,
        name: "Sizes",
        unmounted: false,
        exportName: "Large",
        storyLine: 5,
      },
      {
        ...link,
        line: 10,
        name: "Mounting",
        unmounted: true,
        exportName: "Small",
        storyLine: 11,
      },
    ]);
  });

  test("no Storybook step at all: the feature names no stories file; no scenario, a Background naming one or not: the feature has none", () => {
    expect(
      linksOf("src/Button.feature", [
        "Feature: Button",
        "  Scenario: A",
        "    When I click",
      ]),
    ).toEqual({
      named: undefined,
      storiesFile: undefined,
      storiesLine: undefined,
      links: [],
      errors: [
        {
          message:
            'the scenario "A" names no story, add a story step (a story of the stories file)',
          at: ["src/Button.feature:2"],
        },
        {
          message:
            "the feature names no stories file, add a stories file step to its Background",
          at: ["src/Button.feature:1"],
        },
      ],
    });
    const none = {
      message:
        "the feature has no scenarios, add one (each scenario is a story)",
      at: ["src/Button.feature:1"],
    };
    expect(linksOf("src/Button.feature", ["Feature: Button"]).errors).toEqual([
      none,
    ]);
    // An empty file: no feature at all, the error at its first line.
    expect(linksOf("src/Button.feature", [""]).errors).toEqual([none]);
    expect(
      linksOf("src/Button.feature", [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "./Button.stories.tsx"',
      ]).errors,
    ).toEqual([none]);
  });

  test("the errors of a scenario: no story, two stories, out of its feature's stories file step's reach", () => {
    expect(
      linksOf("src/Button.feature", [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "./Button.stories.tsx"',
        "  Scenario: No story",
        "    When I click",
        "  Scenario: Two stories",
        '    Given the "Primary" story',
        '    And the "Secondary" story',
      ]).errors,
    ).toEqual([
      {
        message:
          'the scenario "Two stories" names 2 stories, keep one story step (the Background\'s steps count too)',
        at: [
          "src/Button.feature:7",
          "src/Button.feature:8",
          "src/Button.feature:6",
        ],
      },
      {
        message:
          'the scenario "No story" names no story, add a story step (a story of the stories file)',
        at: ["src/Button.feature:4"],
      },
    ]);
    expect(
      linksOf("src/Button.feature", [
        "Feature: Button",
        "  Scenario: Named",
        '    Given the stories of "./Button.stories.tsx"',
        '    And the "Primary" story',
        "  Scenario: Not reached",
        '    Given the "Secondary" story',
        "  Scenario: Neither",
        "    When I click",
      ]).errors,
    ).toEqual([
      {
        message:
          'the scenario "Not reached" names no stories file, move the stories file step to the feature\'s Background',
        at: ["src/Button.feature:5"],
      },
      {
        message:
          'the scenario "Neither" names no stories file and no story, move the stories file step to the feature\'s Background and add a story step',
        at: ["src/Button.feature:7"],
      },
    ]);
  });

  test("a scenario without steps: linked by what its Backgrounds name, its rule's too, with the errors of one with steps", () => {
    const stories = '    Given the stories of "./Button.stories.tsx"';
    const story = '    Given the "Primary" story';
    const { links, errors } = linksOf("src/Button.feature", [
      "Feature: Button",
      "  Background:",
      stories,
      "  Rule: Named",
      "    Background:",
      story,
      "    Scenario: Empty",
      "    Scenario Outline: Rows",
      "      Examples:",
      "        | n |",
      "        | 1 |",
      "  Rule: Not named",
      "    Scenario: No story",
    ]);
    expect(
      links.map(({ name, line, exportName, storyLine }) => [
        name,
        line,
        exportName,
        storyLine,
      ]),
    ).toEqual([
      ["Empty", 7, "Primary", 6],
      ["Rows", 11, "Primary", 6],
    ]);
    expect(errors).toEqual([
      {
        message:
          'the scenario "No story" names no story, add a story step (a story of the stories file)',
        at: ["src/Button.feature:13"],
      },
    ]);
    // Every scenario empty: its stories file is the Background's all the same, and missing only without one.
    const messagesOf = (...background: string[]) => {
      const lines = ["  Scenario: A", "  Scenario: B"];
      const written = ["Feature: Button", ...background];
      const messages = (more: string[]) =>
        linksOf("src/Button.feature", [
          ...written,
          ...lines.flatMap((line) => [line, ...more]),
        ]).errors.map(({ message }) => message);
      const empty = messages([]);
      expect(empty).toEqual(messages(["    When I click"]));
      return empty;
    };
    const noStory = (name: string) =>
      `the scenario "${name}" names no story, add a story step (a story of the stories file)`;
    expect(messagesOf("  Background:", stories, story)).toEqual([]);
    expect(messagesOf("  Background:", stories)).toEqual([
      noStory("A"),
      noStory("B"),
    ]);
    expect(messagesOf()).toEqual([
      noStory("A"),
      noStory("B"),
      "the feature names no stories file, add a stories file step to its Background",
    ]);
  });

  test("a stories file step that matches two Storybook steps: that error alone, not that the feature names none", () => {
    const twice = `Given("the stories of {storybook:storiesFile}", (file: string) => {});`;
    const { errors, named } = linksOf(
      "src/Button.feature",
      [
        "Feature: Button",
        "  Background:",
        '    Given the stories of "./Button.stories.tsx"',
        "  Scenario: A",
        '    Given the "Primary" story',
      ],
      storybookStepsOf([
        scanSupportCode(
          [
            `import { Given } from "@cucumber/cucumber";`,
            twice,
            twice,
            `Given("the {storybook:story} story", (story: string) => {});`,
          ].join("\n"),
          "/steps.ts",
        ),
      ]),
    );
    expect(named).toBeUndefined();
    expect(errors.map(({ message }) => message)).toEqual([
      'the step "the stories of "./Button.stories.tsx"" matches 2 Storybook steps, word them so it matches one',
    ]);
  });

  test("the errors of its stories file: missing (still named), a leading /, two steps, one Outline step naming two", () => {
    const at = (lines: string[]) => linksOf("features/files.feature", lines);
    const missing = at([
      "Feature: Files",
      "  Background:",
      '    Given the stories of "src/Missing.stories.ts"',
      "  Scenario: A",
      '    Given the "Primary" story',
    ]);
    expect(missing.errors).toEqual([
      {
        message:
          'the stories file "src/Missing.stories.ts" doesn\'t exist (looked for src/Missing.stories.ts)',
        at: ["features/files.feature:3"],
      },
    ]);
    // Still named: the feature is linked to it, so its event (added) concerns the feature.
    expect(missing).toMatchObject({
      named: path.join(root, "src/Missing.stories.ts"),
      storiesFile: undefined,
      links: [],
    });
    expect(
      at([
        "Feature: Files",
        "  Background:",
        '    Given the stories of "/src/Button.stories.tsx"',
        "  Scenario: A",
        '    Given the "Primary" story',
      ]).errors,
    ).toEqual([
      {
        message:
          'the stories file "/src/Button.stories.tsx" starts with "/", drop the "/" to start from the project\'s root, or start it with "./" or "../" from the feature\'s folder',
        at: ["features/files.feature:3"],
      },
    ]);
    expect(
      at([
        "Feature: Files",
        "  Rule: Button",
        "    Background:",
        '      Given the stories of "src/Button.stories.tsx"',
        "    Scenario: A",
        '      Given the "Primary" story',
        "  Rule: Input",
        "    Background:",
        '      Given the stories of "src/Button.stories.tsx"',
        "    Scenario: B",
        '      Given the "Filled" story',
      ]).errors,
    ).toEqual([
      {
        message:
          "the feature has 2 stories file steps, keep one, in its Background",
        at: ["features/files.feature:4", "features/files.feature:9"],
      },
    ]);
    expect(
      at([
        "Feature: Files",
        "  Scenario Outline: Each",
        '    Given the stories of "<file>"',
        '    And the "Primary" story',
        "    Examples:",
        "      | file                   |",
        "      | src/Button.stories.tsx |",
        "      | src/Input.stories.ts   |",
      ]).errors,
    ).toEqual([
      {
        message:
          "the stories file step names 2 stories files (src/Button.stories.tsx, src/Input.stories.ts), split the feature into one per stories file",
        at: ["features/files.feature:3"],
      },
    ]);
  });
});
