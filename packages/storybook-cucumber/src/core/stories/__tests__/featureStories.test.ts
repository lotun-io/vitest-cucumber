import { readTagsOf } from "@lotun/vitest-cucumber/internal/core";
import { Script } from "node:vm";
import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { titleToPath } from "../../storybook.ts";
import {
  exportNameOf,
  featureLabelOf,
  featureStoriesOf,
} from "../featureStories.ts";
import { storyIdOf } from "../storyIds.ts";

/** Feature file `uri`'s label, `lines` its Gherkin. */
const labelOf = (uri: string, lines: string[]) => {
  const { gherkin } = planOf(lines.join("\n"), uri);
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  return featureLabelOf(gherkin.document, `/p/${uri}`);
};

test("a feature's label: its keyword and name, as written; no name, its file's base name; a `/` a `|`", () => {
  const scenario = ["  Scenario: a", "    Given a step"];
  expect(
    labelOf("src/Header.feature", ["Feature: Logging in", ...scenario]),
  ).toBe("Feature: Logging in");
  expect(labelOf("src/Header.feature", ["Feature:", ...scenario])).toBe(
    "Feature: Header",
  );
  expect(
    labelOf("src/Account.feature.md", [
      "# Feature:",
      "",
      "## Scenario: a",
      "* Given a step",
    ]),
  ).toBe("Feature: Account");
  expect(labelOf("src/Header.stories.feature", ["Feature:", ...scenario])).toBe(
    "Feature: Header.stories",
  );
  expect(
    labelOf("src/Header.feature", [
      "# language: de",
      "Funktionalität:",
      "  Szenario: a",
      "    Angenommen ein Schritt",
    ]),
  ).toBe("Funktionalität: Header");
  expect(
    labelOf("src/Header.feature", ["Feature: Log in/out", ...scenario]),
  ).toBe("Feature: Log in|out");
});

/** Feature file `src/Login.feature` (its Gherkin `source`) as stories: every pickle a link, on the story `Primary`. */
const storiesOf = (
  source: string,
  storiesFile = "/p/src/Login.stories.ts",
  unmounted = false,
) => {
  const { gherkin, tree } = planOf(source, "src/Login.feature");
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  return featureStoriesOf({
    feature: "/p/src/Login.feature",
    pickles: gherkin.pickles,
    tree,
    storiesFile,
    storiesTitle: "Example/Login",
    stories: { exports: ["Primary"], metaTags: [], tags: {} },
    links: gherkin.pickles.map((pickle) => ({
      line: pickle.location?.line ?? 0,
      name: pickle.name,
      tags: readTagsOf(gherkin.document, pickle),
      unmounted,
      storyLine: pickle.location?.line ?? 0,
      exportName: "Primary",
    })),
    label: featureLabelOf(gherkin.document, "/p/src/Login.feature"),
  });
};

test("the meta is the stories file's (its parameters spread with it), its id and title the feature's, nothing else of the plugin's added", () => {
  const { code } = storiesOf("Feature: Login\n");
  expect(code).toContain(
    "  ...__storybookCucumberFeature.metaOf(__storybookCucumberStories),",
  );
  expect(code).toContain('  id: "example-login-feature-login",');
  expect(code).toContain('  title: "Example/Login/Feature: Login",');
  expect(code).not.toContain("parameters");
});

test("a scenario's play: the feature's play of its line, an unmounted one's destructuring `mount` in its parameter (Storybook doesn't render first), any other's not", () => {
  const source = "Feature: Login\n\n  Scenario: Log in\n    Given a step\n";
  expect(storiesOf(source).code).toContain(
    "  play: (context) => __storybookCucumberFeature.play(3, context),",
  );
  expect(storiesOf(source, undefined, true).code).toContain(
    "  play: ({ mount, context }) => __storybookCucumberFeature.play(3, context),",
  );
});

test("a scenario's story's tags: its own as written (`@tag(<name>)` as `<name>`, a removal kept, Storybook's own among them; a feature's before its own), then what a scenario's story never has", () => {
  const { code } = storiesOf(`@tag(!dev) @smoke
Feature: Login

  Scenario: Hidden
    Given a step

  @tag(dev) @tag(!test)
  Scenario: Shown, not tested
    Given a step
`);
  expect(code).toContain('  tags: ["!dev","@smoke","!autodocs","!manifest"],');
  expect(code).toContain(
    '  tags: ["!dev","@smoke","dev","!test","!autodocs","!manifest"],',
  );
});

test("each story's title its place in Vitest's tree, its name its test's (a scenario's the same text as its title's last part)", () => {
  const { scenarios, titles } = storiesOf(`Feature: Login

  Scenario: Log in/out
    Given a step

  Rule: Logged in

    Scenario: Log out
      Given a step

    Scenario Outline: Log out after <button>
      Given a step

      Examples:
        | button |
        | Save   |

  Rule:

    Scenario Outline:
      Given a step

      Examples:
        | n |
        | 1 |
`);
  expect(
    scenarios.map(({ export: exportName, name, title }) => [
      exportName,
      name,
      title,
    ]),
  ).toEqual([
    ["_Log_in_out", "Log in|out", "Example/Login/Feature: Login/Log in|out"],
    [
      "_Logged_in_Log_out",
      "Log out",
      "Example/Login/Feature: Login/Logged in/Log out",
    ],
    [
      "_Logged_in_Log_out_after_Save",
      "Log out after Save",
      "Example/Login/Feature: Login/Logged in/Log out after <button>",
    ],
    [
      "_Rule_Example",
      "Example",
      "Example/Login/Feature: Login/Rule/Scenario Outline",
    ],
  ]);
  // Its scenarios' stories alone: no story of the feature's own.
  expect(titles).toEqual(
    Object.fromEntries(
      scenarios.map(({ export: exportName, title }) => [exportName, title]),
    ),
  );
});

test("a name of symbols alone: its keyword in the title, as an unnamed one's (Storybook's sidebar would throw), an emoji's name kept", () => {
  const { scenarios } = storiesOf(`Feature: Login

  Scenario: ???
    Given a step

  Scenario: 🎉
    Given a step

  Rule: !!!

    Scenario: Log out
      Given a step

    Scenario Outline: ...
      Given a step

      Examples:
        | n |
        | 1 |
`);
  expect(
    scenarios.map(({ export: exportName, name, title }) => [
      exportName,
      name,
      title,
    ]),
  ).toEqual([
    ["_Scenario", "Scenario", "Example/Login/Feature: Login/Scenario"],
    ["Scenario", "🎉", "Example/Login/Feature: Login/🎉"],
    ["_Rule_Log_out", "Log out", "Example/Login/Feature: Login/Rule/Log out"],
    ["_Rule", "...", "Example/Login/Feature: Login/Rule/Scenario Outline"],
  ]);
  for (const { title } of scenarios) {
    expect(() => titleToPath(title)).not.toThrow();
  }
});

test.for([
  ["Log in|out", "_Log_in_out", "log-in-out"],
  ["HTTP request", "_HTTP_request", "http-request"],
  // Words Storybook tells apart by capitals alone would run together.
  ["Buy a B", "_Buy_a_B", "buy-a-b"],
  ["1.5 kg", "_1_5_kg", "1-5-kg"],
  ["15 kg", "_15_kg", "15-kg"],
  // A digit first, a reserved word.
  ["2 items", "_2_items", "2-items"],
  ["delete", "_delete", "delete"],
  // Letters and numbers of any script, as written, with their marks.
  [
    "Prihlásenie používateľa",
    "_Prihlásenie_používateľa",
    "prihlásenie-používateľa",
  ],
  ["ログイン 2", "_ログイン_2", "ログイン-2"],
  ["की का", "_की_का", "की-का"],
  ["ที่", "_ที่", "ที่"],
  ["ko\u0302n\u030c", "_ko\u0302n\u030c", "ko\u0302n\u030c"],
  // Not `ID_Continue` (Unicode's other numbers): dropped.
  ["Price per m²", "_Price_per_m", "price-per-m"],
  ["Step ① of ½", "_Step_of", "step-of"],
  // An emoji, its variation selector (a mark) with it.
  ["Party \u2764\ufe0f", "_Party", "party"],
  ["\u26a0\ufe0f Payment fails", "_Payment_fails", "payment-fails"],
  // No word: an id of its own still.
  ["🎉", "Scenario", "scenario"],
  ["²", "Scenario", "scenario"],
  ["", "Scenario", "scenario"],
] as const)(
  "a story's export, and the id Storybook makes of it: %j",
  ([name, exported, id]) => {
    expect(exportNameOf(name)).toBe(exported);
    expect(storyIdOf("Cart", exported)).toBe(`cart--${id}`);
    // One JavaScript parses.
    expect(
      () => new Script(`"use strict"; const ${exported} = 1;`),
    ).not.toThrow();
  },
);

test("a story's export: its rule's name before its own, so one name in two rules is two stories", () => {
  const { scenarios } = storiesOf(`Feature: Login

  Scenario: Log in
    Given a step

  Rule: Guests

    Scenario: Log in
      Given a step

  Rule: Members

    Scenario: Log in
      Given a step
`);
  expect(scenarios.map(({ export: exportName }) => exportName)).toEqual([
    "_Log_in",
    "_Guests_Log_in",
    "_Members_Log_in",
  ]);
});

test("the stories file's import: a relative path, in a folder named with a dot too (not a package's name)", () => {
  expect(storiesOf("Feature: Login\n").code).toContain(
    'import * as __storybookCucumberStories from "./Login.stories.ts";',
  );
  expect(
    storiesOf("Feature: Login\n", "/p/src/.design/Login.stories.ts").code,
  ).toContain(
    'import * as __storybookCucumberStories from "./.design/Login.stories.ts";',
  );
  expect(
    storiesOf("Feature: Login\n", "/p/shared/Login.stories.ts").code,
  ).toContain(
    'import * as __storybookCucumberStories from "../shared/Login.stories.ts";',
  );
});
