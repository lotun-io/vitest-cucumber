import { createFeaturePlans } from "@lotun/vitest-cucumber/internal/core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Reporter, TestSpecification, Vitest } from "vitest/node";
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

/** A run's reporter, as this has it told of a run's start. */
type RunStart = Pick<Reporter, "onTestRunStart">;

/** A Vitest as Storybook's UI runs one: its reporters, its name filter, `files` its test files. */
const fakeVitest = (reporters: unknown[]) => {
  const warn = vi.fn<(message: string) => void>();
  let filter: RegExp | undefined;
  return {
    config: { reporters: [...reporters] },
    logger: { warn },
    setGlobalTestNamePattern: (pattern?: RegExp) => {
      filter = pattern;
    },
    /** A run of `files`: its filter once its reporters are told, all at once, that it starts. */
    run: async function (files: string[]) {
      const specifications = files.map(
        (moduleId) => ({ moduleId }) as TestSpecification,
      );
      await Promise.all(
        (this.config.reporters as RunStart[]).map((reporter) =>
          reporter.onTestRunStart?.(specifications),
        ),
      );
      return filter;
    },
  };
};

/**
 * Storybook's manager, as far as a run from its UI goes: the stories asked for (of `index`, its story
 * index) each given to its filter, their files run by `vitest`.
 */
class StorybookManager {
  vitest?: ReturnType<typeof fakeVitest>;
  index: (Story & { file: string })[];
  constructor(index: (Story & { file: string })[]) {
    this.index = index;
  }
  /** The filter Vitest runs the stories `storyIds` by (none named: every story). */
  async filterOf(...storyIds: string[]) {
    const stories = this.index.filter(
      ({ id }) => storyIds.length === 0 || storyIds.includes(id),
    );
    const filters = stories.map((story) =>
      storyIds.length === 0 ? "" : this.buildStoryTestNamePattern(story),
    );
    this.vitest?.setGlobalTestNamePattern(
      storyIds.length === 0 ? undefined : new RegExp(filters.join("|")),
    );
    return this.vitest?.run([...new Set(stories.map(({ file }) => file))]);
  }
  buildStoryTestNamePattern(story: Story) {
    return `^${RegExp.escape(story.name)}$`;
  }
}

/** The plugin made for a Vitest whose reporters are `reporters`: that Vitest, the features it planned. */
const configure = (reporters: unknown[]) => {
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
  // The plugin's own, there first: a run reads the disk.
  const runStart: RunStart = { onTestRunStart: () => plans.cache.clear() };
  const vitest = fakeVitest([...reporters, runStart]);
  const planned = vi.fn(storybookPlans.storybookPlanOf);
  runFromUi(vitest as unknown as Vitest, { storybookPlanOf: planned });
  return { vitest, planned, warn: vitest.logger.warn };
};

/** The plugin made for the Vitest `manager` starts. */
const start = (manager: StorybookManager) => {
  const made = configure(["default", reporterOf(manager)]);
  manager.vitest = made.vitest;
  return made;
};

/** Storybook's reporter, its test manager's `vitestManager` the one given. */
const reporterOf = (vitestManager: unknown) => ({
  testManager: { vitestManager },
});

/** Of the tests named `names`, the ones `filter` runs. */
const matching = (filter: RegExp | undefined, ...names: string[]) =>
  names.filter((name) => filter?.test(name) ?? true);

test("a scenario runs its own test: its feature's, its rule's and its outline's names before its own", async () => {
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
    { id: "shop-cart-feature-pay--cash-card", name: "Cash|card", file },
    { id: "shop-cart-feature-pay--abroad-in-euros", name: "In euros", file },
  ]);
  start(manager);
  const tests = ["Pay > Cash/card", "Pay > Abroad > In <currency> > In euros"];

  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--cash-card"),
      ...tests,
    ),
  ).toEqual([tests[0]]);
  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--abroad-in-euros"),
      ...tests,
    ),
  ).toEqual([tests[1]]);
});

test("one name in a feature twice, its rule's the other: each its own test, by its story's id", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n  Rule: Abroad\n    Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card", file },
    { id: "shop-cart-feature-pay--abroad-by-card", name: "By card", file },
  ]);
  start(manager);
  const tests = ["Pay > By card", "Pay > Abroad > By card"];

  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--by-card"),
      ...tests,
    ),
  ).toEqual([tests[0]]);
  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--abroad-by-card"),
      ...tests,
    ),
  ).toEqual([tests[1]]);
});

test("an unnamed feature has no suite: its scenario's own name", async () => {
  const file = writeFeature("features/pay.feature", "", "  Scenario: a/b\n");
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--a-b", name: "a|b", file },
  ]);
  start(manager);
  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--a-b"),
      "a/b",
      "a|b",
    ),
  ).toEqual(["a/b"]);
});

test("names of symbols alone, their keywords in the title: the test's own names still", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Rule: !!!\n    Scenario: ???\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--rule-scenario", name: "Scenario", file },
  ]);
  start(manager);
  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--rule-scenario"),
      "Pay > !!! > ???",
      "Scenario",
    ),
  ).toEqual(["Pay > !!! > ???"]);
});

test("ordinary stories keep Storybook's filter, alone and next to a scenario; a broken feature stops nothing", async () => {
  const pay = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const broken = write(
    "features/broken.feature",
    "Feature: Broken\n  nonsense\n",
  );
  const stories = path.join(root, "src/Cart.stories.ts");
  const manager = new StorybookManager([
    { id: "shop-cart--default", name: "Default", file: stories },
    { id: "shop-cart-feature-pay--by-card", name: "By card", file: pay },
    { id: "broken--gone", name: "Gone", file: broken },
  ]);
  const { planned } = start(manager);
  const tests = ["Default", "Other", "By card", "Pay > By card"];

  expect(
    matching(await manager.filterOf("shop-cart--default"), ...tests),
  ).toEqual(["Default"]);
  expect(planned).not.toHaveBeenCalled();
  expect(
    matching(
      await manager.filterOf(
        "shop-cart--default",
        "shop-cart-feature-pay--by-card",
        "broken--gone",
      ),
      ...tests,
    ),
  ).toEqual(["Default", "Pay > By card"]);
});

test("only the features asked for are planned, each once", async () => {
  /** A feature `name` of two scenarios: its file, and its stories in Storybook's index. */
  const feature = (name: string) => {
    const file = writeFeature(
      `features/${name}.feature`,
      name,
      "  Scenario: one\n  Scenario: two\n",
    );
    const stories = ["one", "two"].map((story) => ({
      id: `shop-cart-feature-${name}--${story}`,
      name: story,
      file,
    }));
    return { file, stories };
  };
  const pay = feature("pay");
  const manager = new StorybookManager([
    ...pay.stories,
    ...feature("ship").stories,
  ]);
  const { planned } = start(manager);
  await manager.filterOf(
    "shop-cart-feature-pay--one",
    "shop-cart-feature-pay--two",
  );
  expect(planned.mock.calls).toEqual([[pay.file]]);
});

test("the names are the files' as a run starts: a feature renamed, its stories file titled anew", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card", file },
  ]);
  start(manager);
  await manager.filterOf("shop-cart-feature-pay--by-card");

  writeFeature("features/pay.feature", "Checkout", "  Scenario: By cash\n");
  writeStories("Shop/Till");
  manager.index = [
    { id: "shop-till-feature-checkout--by-cash", name: "By cash", file },
  ];
  expect(
    matching(
      await manager.filterOf("shop-till-feature-checkout--by-cash"),
      "Checkout > By cash",
      "By cash",
    ),
  ).toEqual(["Checkout > By cash"]);
});

test("Vitest restarted with the same manager: wrapped again, Storybook's own method the one called", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card", file },
  ]);
  const own = vi.spyOn(StorybookManager.prototype, "buildStoryTestNamePattern");
  const first = start(manager);
  start(manager);
  expect(
    matching(
      await manager.filterOf("shop-cart-feature-pay--by-card"),
      "Pay > By card",
      "By card",
    ),
  ).toEqual(["Pay > By card"]);
  // Of its own name, then of its test's.
  expect(own.mock.calls.map(([{ name }]) => name)).toEqual([
    "By card",
    "Pay > By card",
  ]);
  expect(first.planned).not.toHaveBeenCalled();
  own.mockRestore();
});

test("a run that asks for no story (every test, a watched file's) has no filter, one asked for before it or not", async () => {
  const file = writeFeature(
    "features/pay.feature",
    "Pay",
    "  Scenario: By card\n",
  );
  const manager = new StorybookManager([
    { id: "shop-cart-feature-pay--by-card", name: "By card", file },
  ]);
  const { planned } = start(manager);
  expect(await manager.filterOf()).toBeUndefined();
  expect(planned).not.toHaveBeenCalled();
  await manager.filterOf("shop-cart-feature-pay--by-card");
  expect(await manager.filterOf()).toBeUndefined();
  expect(planned).toHaveBeenCalledOnce();
});

test("a manager without the method is left as it is, with a warning; no manager (the command line), nothing", () => {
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
