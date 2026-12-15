import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { featureLinksOf } from "../featureLinks.ts";
import { defaultLinks, setLinksTransform } from "../linksTransform.ts";
import { scanSupportCode, storybookStepsOf } from "../storybookSteps.ts";

const steps = storybookStepsOf([
  scanSupportCode(
    [
      `import { Given } from "@cucumber/cucumber";`,
      `Given("the {storybook:story} story", (story: string) => {});`,
      `Given("the stories of {storybook:storiesFile}", (file: string) => {});`,
    ].join("\n"),
    "/steps.ts",
  ),
]);

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "links-transform-"));
  mkdirSync(path.join(root, "src"));
  writeFileSync(path.join(root, "src/Empty.stories.ts"), "");
  writeFileSync(path.join(root, "src/Button.stories.ts"), "");
});

afterEach(() => {
  setLinksTransform(undefined);
  rmSync(root, { recursive: true, force: true });
});

/** The links of `features/f.feature`, `lines` its Gherkin. */
const linksOf = (lines: string[]) => {
  const uri = "features/f.feature";
  const { gherkin } = planOf(lines.join("\n"), uri);
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  return featureLinksOf({
    feature: path.join(root, uri),
    uri,
    root,
    steps,
    ...gherkin,
  });
};

const unlinked = [
  "Feature: F",
  "  Scenario: A",
  "    Given a step",
  "  Scenario Outline: B <n>",
  "    Given a step",
  "    Examples:",
  "      | n |",
  "      | 1 |",
];

test("no transform: a feature without Storybook steps is an error", () => {
  expect(linksOf(unlinked).errors.map(({ message }) => message)).toContain(
    "the feature names no stories file, add a stories file step to its Background",
  );
});

test("the default links: a feature naming no stories file and no story runs on the given story, each scenario at its own line", () => {
  setLinksTransform(defaultLinks("src/Empty.stories.ts", "Basic"));
  const { errors, storiesFile, storiesLine, links } = linksOf(unlinked);
  expect(errors).toEqual([]);
  expect(storiesFile).toBe(path.join(root, "src/Empty.stories.ts"));
  expect(storiesLine).toBe(1);
  expect(links).toEqual([
    {
      line: 2,
      name: "A",
      tags: [],
      unmounted: false,
      storyLine: 2,
      exportName: "Basic",
    },
    {
      line: 8,
      name: "B 1",
      tags: [],
      unmounted: false,
      storyLine: 8,
      exportName: "Basic",
    },
  ]);
});

test("the default links leave a feature that names either as written: its own links, its errors", () => {
  setLinksTransform(defaultLinks("src/Empty.stories.ts", "Basic"));
  const own = linksOf([
    "Feature: F",
    "  Background:",
    '    Given the stories of "src/Button.stories.ts"',
    "  Scenario: A",
    '    Given the "Primary" story',
  ]);
  expect(own.errors).toEqual([]);
  expect(own.storiesFile).toBe(path.join(root, "src/Button.stories.ts"));
  expect(own.links.map(({ exportName }) => exportName)).toEqual(["Primary"]);
  const partial = linksOf([
    "Feature: F",
    "  Background:",
    '    Given the stories of "src/Button.stories.ts"',
    "  Scenario: A",
    "    Given a step",
  ]);
  expect(partial.errors.map(({ message }) => message)).toEqual([
    'the scenario "A" names no story, add a story step (a story of the stories file)',
  ]);
});
