import { defineSupport } from "@lotun/vitest-cucumber";
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { STORY_RENDER_PHASE_CHANGED } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { runStory, type StoryContextLike } from "../../story.ts";
import { previewRuntime } from "../runtime.ts";

/** Storybook's channel as the page has it (`addons.getChannel()`'s): its listeners, by event. */
const listeners = new Map<string, Set<(payload: unknown) => void>>();
addons.setChannel({
  on: (event: string, listener: (payload: unknown) => void) => {
    const each = listeners.get(event) ?? new Set();
    each.add(listener);
    listeners.set(event, each);
  },
  off: (event: string, listener: (payload: unknown) => void) => {
    listeners.get(event)?.delete(listener);
  },
} as unknown as Parameters<typeof addons.setChannel>[0]);

/** Storybook's story `storyId` going to `newPhase`. */
const phase = (storyId: string, newPhase: string) => {
  for (const listener of [
    ...(listeners.get(STORY_RENDER_PHASE_CHANGED) ?? []),
  ]) {
    listener({ storyId, newPhase });
  }
};

/** What the console got, in order: a group's label, an error, a group's end. */
let logged: unknown[][];

beforeEach(() => {
  logged = [];
  listeners.clear();
  vi.spyOn(console, "group").mockImplementation((label: unknown) => {
    logged.push(["group", label]);
  });
  vi.spyOn(console, "groupEnd").mockImplementation(() => {
    logged.push(["end"]);
  });
  vi.spyOn(console, "error").mockImplementation((value: unknown) => {
    logged.push(["error", value]);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const uri = "features/cart.feature";
const { gherkin } = planOf(
  `Feature: Cart

  Scenario: Paying
    Given a cart
    And a card

  Scenario: Empty
    Given a cart
`,
  uri,
);
if (!gherkin) {
  throw new Error("the feature has no plan");
}
const feature: Feature = {
  cwd: "/project",
  uri,
  gherkin,
  options: { dryRun: false, strict: true, worldParameters: {} },
};
/** The scenarios' lines. */
const paying = 3;
const empty = 7;

type Support = ReturnType<typeof defineSupport>;

/**
 * A preview's runtime whose support code is `define`'s calls (none without it: the preset's
 * module not served), how often it was loaded, and a story playing a scenario on it: its steps as
 * the Interactions panel has them (`✓`, `✗`), what its play threw.
 */
const previewOf = (define?: (support: Support) => void) => {
  let loads = 0;
  const runtime = previewRuntime({
    support: () =>
      Promise.resolve(
        define && {
          run: feature,
          importSupport: () => {
            loads += 1;
            define(defineSupport());
            return Promise.resolve();
          },
        },
      ),
    locate: () => (stacks) =>
      Promise.resolve(
        stacks.map((_, index) => ({
          uri: "features/steps.ts",
          line: index + 1,
          column: 1,
        })),
      ),
  });
  const play = async (line: number, more: Partial<StoryContextLike> = {}) => {
    const steps: string[] = [];
    const context: StoryContextLike = {
      abortSignal: new AbortController().signal,
      id: `cart--${String(line)}`,
      parameters: { throwPlayFunctionExceptions: false },
      // Storybook's `step`: its play's error thrown again.
      step: async (label, code) => {
        try {
          await code();
          steps.push(`✓ ${label}`);
        } catch (error) {
          steps.push(`✗ ${label}`);
          throw error;
        }
      },
      ...more,
    };
    let thrown: unknown;
    await runStory(context, (aroundStep) =>
      runtime.runScenario(feature, line, context, aroundStep),
    ).catch((error: unknown) => {
      thrown = error;
    });
    return { steps, thrown, context };
  };
  return { ...runtime, play, loads: () => loads };
};

const passes = () => {};

test("a scenario that passes: its steps the story's steps, nothing thrown, no console group", async () => {
  const preview = previewOf(({ Given }) => {
    Given("a cart", passes);
    Given("a card", passes);
  });
  expect(await preview.play(paying)).toMatchObject({
    steps: ["✓ Given a cart", "✓ And a card"],
    thrown: undefined,
  });
  expect(logged).toEqual([]);
});

test("the support code is loaded once and BeforeAll runs once, whichever comes first: the project's `beforeAll` or a story", async () => {
  let ran = 0;
  const define = ({ Given, BeforeAll }: Support) => {
    BeforeAll(() => {
      ran += 1;
    });
    Given("a cart", passes);
    Given("a card", passes);
  };
  const projectFirst = previewOf(define);
  await projectFirst.beforeAll();
  await projectFirst.play(paying);
  await projectFirst.play(empty);
  expect([projectFirst.loads(), ran]).toEqual([1, 1]);
  const storyFirst = previewOf(define);
  await storyFirst.play(paying);
  await storyFirst.beforeAll();
  expect([storyFirst.loads(), ran]).toEqual([1, 2]);
});

test("AfterAll runs once, only if BeforeAll ran, and a later story runs BeforeAll again", async () => {
  const ran: string[] = [];
  const preview = previewOf(({ Given, BeforeAll, AfterAll }) => {
    BeforeAll(() => {
      ran.push("BeforeAll");
    });
    AfterAll(() => {
      ran.push("AfterAll");
    });
    Given("a cart", passes);
  });
  await preview.afterAll();
  expect(ran).toEqual([]);
  await preview.play(empty);
  await preview.afterAll();
  await preview.afterAll();
  expect(ran).toEqual(["BeforeAll", "AfterAll"]);
  await preview.play(empty);
  expect(ran).toEqual(["BeforeAll", "AfterAll", "BeforeAll"]);
  expect(preview.loads()).toBe(1);
});

test("a failed step: its error thrown as it is, in the scenario's console group, closed at the story's next phase", async () => {
  const error = new Error("no card");
  const preview = previewOf(({ Given }) => {
    Given("a cart", passes);
    Given("a card", () => {
      throw error;
    });
  });
  const { steps, thrown, context } = await preview.play(paying);
  expect(steps).toEqual(["✓ Given a cart", "✗ And a card"]);
  expect(thrown).toBe(error);
  expect(logged).toEqual([["group", "Scenario: Paying"]]);
  phase(context.id ?? "", "completing");
  expect(logged).toEqual([["group", "Scenario: Paying"], ["end"]]);
});

test("several failures: one AggregateError without a stack, its members logged in the group", async () => {
  const step = new Error("no cart");
  const hook = new Error("no receipt");
  const preview = previewOf(({ Given, After }) => {
    Given("a cart", () => {
      throw step;
    });
    After(() => {
      throw hook;
    });
  });
  const { thrown, context } = await preview.play(empty);
  expect(thrown).toBeInstanceOf(AggregateError);
  expect(thrown).toMatchObject({
    message: "the scenario failed with 2 errors",
    stack: "",
    errors: [step, hook],
  });
  phase(context.id ?? "", "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Empty"],
    ["error", step],
    ["error", hook],
    ["end"],
  ]);
});

test("a skipped scenario passes, its skip a note among the story's steps", async () => {
  const preview = previewOf(({ Given }) => {
    Given("a cart", () => "skipped");
  });
  expect(await preview.play(empty)).toMatchObject({
    steps: ["✓ Given a cart", "✓ Skipped: skipped step: Given a cart"],
    thrown: undefined,
  });
});

test("a failed BeforeAll: each story's failure, a failed `BeforeAll` step in it, the hooks not run again; the project's `beforeAll` throws it too", async () => {
  const error = new Error("no server");
  let ran = 0;
  const preview = previewOf(({ Given, BeforeAll }) => {
    BeforeAll(() => {
      ran += 1;
      throw error;
    });
    Given("a cart", passes);
  });
  await expect(preview.beforeAll()).rejects.toBe(error);
  for (const line of [paying, empty]) {
    expect(await preview.play(line)).toMatchObject({
      steps: ["✗ BeforeAll"],
      thrown: error,
    });
  }
  expect(ran).toBe(1);
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["group", "Scenario: Empty"],
  ]);
});

test("failed AfterAll hooks: one AggregateError, its members logged in a group of its own as it's thrown", async () => {
  const first = new Error("no logout");
  const second = new Error("no cleanup");
  const preview = previewOf(({ Given, AfterAll }) => {
    AfterAll(() => {
      throw first;
    });
    AfterAll(() => {
      throw second;
    });
    Given("a cart", passes);
  });
  await preview.play(empty);
  await expect(preview.afterAll()).rejects.toMatchObject({
    message: "AfterAll failed with 2 errors",
    errors: [second, first],
  });
  expect(logged).toEqual([
    ["group", "AggregateError: AfterAll failed with 2 errors"],
    ["error", second],
    ["error", first],
    ["end"],
  ]);
});

test("a support file that throws as it's imported: each story's failure in its console group, an AggregateError's members logged, the files imported once", async () => {
  const first = new Error("first");
  const error = new AggregateError([first], "two failed to load");
  const preview = previewOf(() => {
    throw error;
  });
  const { steps, thrown, context } = await preview.play(paying);
  expect(steps).toEqual([]);
  expect(thrown).toBe(error);
  phase(context.id ?? "", "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", first],
    ["end"],
  ]);
  expect((await preview.play(empty)).thrown).toBe(error);
  expect(preview.loads()).toBe(1);
  await expect(preview.beforeAll()).rejects.toBe(error);
});

test("without the preset's support module: the addon's error asking to report it, the story's failure", async () => {
  const { thrown } = await previewOf().play(paying);
  expect((thrown as Error).message).toBe(
    "[@lotun/storybook-cucumber] the preview's support code isn't served by the addon's preset (a bug in @lotun/storybook-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)",
  );
  expect(logged).toEqual([["group", "Scenario: Paying"]]);
});

test("no scenario at the line: the addon's error, the support code not loaded", async () => {
  const preview = previewOf(({ Given }) => {
    Given("a cart", passes);
  });
  const { thrown } = await preview.play(99);
  expect((thrown as Error).message).toContain(
    "no scenario at features/cart.feature:99",
  );
  expect(preview.loads()).toBe(0);
});

test("a story aborted as its step runs: the step fails at once, the play throws", async () => {
  const abort = new AbortController();
  const preview = previewOf(({ Given }) => {
    Given("a cart", () => {
      abort.abort();
      return new Promise(() => {});
    });
  });
  const { steps, thrown } = await preview.play(empty, {
    abortSignal: abort.signal,
  });
  expect(steps).toEqual(["✗ Given a cart"]);
  expect(thrown).toBeInstanceOf(Error);
});
