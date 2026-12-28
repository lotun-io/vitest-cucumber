import { createFeaturePlans } from "@lotun/vitest-cucumber/internal/core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestProject, Vitest } from "vitest/node";
import { slash } from "../../../utils/slash.ts";
import { csfIndexers } from "../../stories/__tests__/csfIndexer.ts";
import { createStorybookPlans } from "../../stories/storybookPlans.ts";
import { runFromUi } from "../uiRuns.ts";

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "ui-runs-"));
  write(
    "support/storybook.ts",
    [
      `Given("the {storybook:story} story", () => {});`,
      `Given("the stories of {storybook:storiesFile}", () => {});`,
    ].join("\n"),
  );
  writeStories("Shop/Cart");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const write = (name: string, content: string) => {
  const file = slash(path.join(root, name));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
};

const writeStories = (title: string) =>
  write(
    "src/Cart.stories.ts",
    `export default { title: ${JSON.stringify(title)} };\nexport const Default = {};\n`,
  );

/** A feature file `name` (its `Feature:` line's name `feature`), its `scenarios` each on the story `Default`. */
const writeFeature = (name: string, feature: string, scenarios: string) =>
  write(
    name,
    `Feature: ${feature}
  Background:
    Given the stories of "src/Cart.stories.ts"
${scenarios.replaceAll(/^( *)Scenario.*$/gm, '$&\n$1  Given the "Default" story')}`,
  );

interface Story {
  id: string;
  name: string;
}

/**
 * Storybook's manager, as far as a run from its UI goes: the stories asked for (`index`, its story
 * index) each given to its filter, the filters kept in `filters`.
 */
class StorybookManager {
  filters: string[] = [];
  index: Story[];
  constructor(index: Story[]) {
    this.index = index;
  }
  async runTests({ storyIds }: { storyIds?: string[] }) {
    await Promise.resolve();
    this.filters = this.index
      .filter(({ id }) => storyIds?.includes(id))
      .map((story) => this.buildStoryTestNamePattern(story));
  }
  buildStoryTestNamePattern(story: Story) {
    return `^${story.name}$`;
  }
}

/** The plugin made for a Vitest whose reporters are `reporters`, the project's files `testFiles`. */
const configure = (reporters: unknown[], testFiles: string[] = []) => {
  const plans = createFeaturePlans({
    root: () => root,
    options: { import: ["support"] },
  });
  const storybookPlans = createStorybookPlans({
    plans,
    root: () => root,
    titleOf: (_file, userTitle) => Promise.resolve(userTitle ?? "Listed"),
    indexers: csfIndexers,
  });
  const warn = vi.fn<(message: string) => void>();
  runFromUi(
    { config: { reporters }, logger: { warn } } as unknown as Vitest,
    {
      globTestFiles: () => Promise.resolve({ testFiles }),
    } as unknown as TestProject,
    { plans, storybookPlans },
  );
  return { warn };
};

/** Storybook's reporter, its test manager's `vitestManager` the one given. */
const reporterOf = (vitestManager: unknown) => ({
  testManager: { vitestManager },
});

/** The filters Storybook makes as the stories of `index` named by `storyIds` are run. */
const filtersOf = async (
  manager: StorybookManager,
  ...storyIds: string[]
): Promise<string[]> => {
  await manager.runTests({ storyIds });
  return manager.filters;
};

test("a scenario's filter is its test's full name: its feature's, its rule's and its outline's names before its own", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    `  Scenario: Cash/card
  Rule: Abroad
    Scenario Outline: In <currency>
      Examples:
        | currency |
        | euros    |
`,
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--cash-card", name: "Cash|card" },
    { id: "shop-cart-feature-pay--abroad-in-euros", name: "In euros" },
  ]);
  configure(["default", reporterOf(manager)], [file]);

  expect(await filtersOf(manager, "shop-cart-feature-pay--cash-card")).toEqual([
    "^Pay > Cash/card$",
  ]);
  expect(
    await filtersOf(manager, "shop-cart-feature-pay--abroad-in-euros"),
  ).toEqual(["^Pay > Abroad > In <currency> > In euros$"]);
});

test("one name in a feature twice, its rule's the other: each its own filter, by its story's id", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n  Rule: Abroad\n    Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card" },
    { id: "shop-cart-feature-pay--abroad-by-card", name: "By card" },
  ]);
  configure([reporterOf(manager)], [file]);

  expect(await filtersOf(manager, "shop-cart-feature-pay--by-card")).toEqual([
    "^Pay > By card$",
  ]);
  expect(
    await filtersOf(manager, "shop-cart-feature-pay--abroad-by-card"),
  ).toEqual(["^Pay > Abroad > By card$"]);
});

test("an unnamed feature has no suite: its scenario's own name", async () => {
  const file = writeFeature("features/pay.feature", "", "  Scenario: a/b\n");
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--a-b", name: "a|b" },
  ]);
  configure([reporterOf(manager)], [file]);
  expect(await filtersOf(manager, "shop-cart-feature-pay--a-b")).toEqual([
    "^a/b$",
  ]);
});

test("names of symbols alone, their keywords in the title: the test's own names still", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Rule: !!!\n    Scenario: ???\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--rule-scenario", name: "Scenario" },
  ]);
  configure([reporterOf(manager)], [file]);
  expect(
    await filtersOf(manager, "shop-cart-feature-pay--rule-scenario"),
  ).toEqual(["^Pay > !!! > ???$"]);
});

test("an ordinary story is given as it is, next to a scenario and a broken feature too", async () => {
  const files = [
    writeFeature("features/pay.feature", "Pay", "  Scenario: By card\n"),
    write("features/broken.feature", "Feature: Broken\n  nonsense\n"),
    write("src/Other.stories.ts", "export default {};\n"),
  ];
  const manager = new StorybookManager([
    { id: "shop-cart--default", name: "Default" },
    { id: "shop-cart-feature-pay--by-card", name: "By card" },
  ]);
  configure([reporterOf(manager)], files);
  expect(
    await filtersOf(
      manager,
      "shop-cart--default",
      "shop-cart-feature-pay--by-card",
    ),
  ).toEqual(["^Default$", "^Pay > By card$"]);
});

test("the names are the files' as a run is asked for: a feature renamed, its stories file titled anew", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card" },
  ]);
  configure([reporterOf(manager)], [file]);
  await filtersOf(manager, "shop-cart-feature-pay--by-card");

  writeFeature("features/pay.feature", "Checkout", "  Scenario: By cash\n");
  writeStories("Shop/Till");
  manager.index = [
    { id: "shop-till-feature-checkout--by-cash", name: "By cash" },
  ];
  expect(
    await filtersOf(manager, "shop-till-feature-checkout--by-cash"),
  ).toEqual(["^Checkout > By cash$"]);
});

test("Vitest restarted with the same manager: wrapped again, Storybook's own method called once", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const runs = vi.spyOn(StorybookManager.prototype, "runTests");
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card" },
  ]);
  // The last one's files are the ones read: the first's are none.
  configure([reporterOf(manager)]);
  configure([reporterOf(manager)], [file]);
  expect(await filtersOf(manager, "shop-cart-feature-pay--by-card")).toEqual([
    "^Pay > By card$",
  ]);
  expect(runs).toHaveBeenCalledTimes(1);
  runs.mockRestore();
});

test("every test run (no story named): Storybook's own run, nothing read", async () => {
  const manager = new StorybookManager([]);
  // A file that can't be read isn't.
  configure([reporterOf(manager)], ["/missing/pay.feature"]);
  await manager.runTests({});
  expect(manager.filters).toEqual([]);
});

test("a manager without the methods is left as it is, with a warning; no manager (the command line), nothing", () => {
  const unknown = { runTests: () => Promise.resolve() };
  const { warn } = configure([reporterOf(unknown)]);
  expect(Object.keys(unknown)).toEqual(["runTests"]);
  expect(warn.mock.calls).toEqual([
    [
      "[@lotun/storybook-cucumber] a scenario can't be run from Storybook's UI with this version of @storybook/addon-vitest, run every test there instead",
    ],
  ]);

  vi.stubEnv("VITEST_CHILD_PROCESS", undefined);
  expect(configure(["default", {}]).warn).not.toHaveBeenCalled();
  // Storybook's own process, its manager not where it was.
  vi.stubEnv("VITEST_CHILD_PROCESS", "true");
  expect(configure(["default", {}]).warn).toHaveBeenCalledOnce();
});
