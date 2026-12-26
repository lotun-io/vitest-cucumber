import { defineSupport } from "@lotun/vitest-cucumber";
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { STORY_RENDER_PHASE_CHANGED } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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
const previewOf = (
  define?: (support: Support) => void,
  timeouts?: { hook: number },
) => {
  let loads = 0;
  const runtime = previewRuntime({
    support: () =>
      Promise.resolve(
        define && {
          run: feature,
          importSupport: () => {
            loads += 1;
            if (timeouts) {
              defineSupport((sb) =>
                sb.timeouts(timeouts).define((support) => {
                  define(support as unknown as Support);
                }),
              );
            } else {
              define(defineSupport());
            }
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
    const leave = runtime.enterStory(context);
    await runStory(context, (around) =>
      runtime.runScenario(feature, line, context, around),
    ).catch((error: unknown) => {
      thrown = error;
    });
    return { steps, thrown, context, leave };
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

test("no limits while it plays: a definition's own `timeout`, a number or a tag's name, isn't one", async () => {
  const slow = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
  const preview = previewOf(({ Given, Before, AfterStep }) => {
    Before({ timeout: 1 }, slow);
    AfterStep({ timeout: "slowHook" }, slow);
    Given("a cart", passes);
    Given("a card", passes);
  });
  expect(await preview.play(paying)).toMatchObject({ thrown: undefined });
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
  const preview = previewOf(({ Given, AfterStep }) => {
    Given("a cart", () => {
      throw step;
    });
    AfterStep(() => {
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

test("a failed AfterAll hook: its error thrown as it is, nothing logged, the hooks after it skipped", async () => {
  const error = new Error("no cleanup");
  const skipped = vi.fn();
  const preview = previewOf(({ Given, AfterAll }) => {
    // In reverse: the last declared runs first.
    AfterAll(skipped);
    AfterAll(() => {
      throw error;
    });
    Given("a cart", passes);
  });
  await preview.play(empty);
  await expect(preview.afterAll()).rejects.toBe(error);
  expect(skipped).not.toHaveBeenCalled();
  expect(logged).toEqual([]);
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

describe("a story left", () => {
  const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));
  const never = () => new Promise<void>(() => undefined);
  const hung = Symbol("hung");
  const within = <T>(ms: number, promise: Promise<T>) =>
    Promise.race([promise, wait(ms).then(() => hung)]);

  test("its After hooks run then, once however often Storybook asks, each waited for; not as its play ends", async () => {
    const ran: string[] = [];
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", () => {
        ran.push("step");
      });
      After(async () => {
        ran.push("After starts");
        await wait(20);
        ran.push("After ends");
      });
    });
    const { leave, thrown } = await preview.play(empty);
    await wait(20);
    expect([thrown, ran]).toEqual([undefined, ["step"]]);
    await Promise.all([leave(), leave(), leave()]);
    expect(ran).toEqual(["step", "After starts", "After ends"]);
    await leave();
    expect(ran).toHaveLength(3);
    expect(logged).toEqual([]);
  });

  test("as its step runs: the step's signal aborts, its play ends half a second later at most, then the After hooks run", async () => {
    const ran: string[] = [];
    const abort = new AbortController();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", ({ signal }) => {
        signal.addEventListener("abort", () => ran.push("aborted"));
        setTimeout(() => {
          abort.abort();
        }, 10);
        return never();
      });
      After(() => {
        ran.push("After");
      });
    });
    const started = performance.now();
    const { steps, thrown, leave } = await preview.play(empty, {
      abortSignal: abort.signal,
    });
    expect(performance.now() - started).toBeLessThan(900);
    expect(steps).toEqual(["✗ Given a cart"]);
    expect(thrown).toBeInstanceOf(Error);
    await leave();
    expect(ran).toEqual(["aborted", "After"]);
  });

  test("its After hooks' failures are the console's, in its scenario's group, a step's not logged again; one that hangs is stopped by its own limit, else the project's", async () => {
    const boom = new Error("boom");
    const stepFailure = new Error("the step's");
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", () => {
        throw stepFailure;
      });
      After(() => {
        throw boom;
      });
    });
    const { leave, thrown, context } = await preview.play(empty);
    expect(thrown).toBe(stepFailure);
    phase(context.id ?? "", "completing");
    logged = [];
    await leave();
    expect(logged).toEqual([
      ["group", "Scenario: Empty"],
      ["error", boom],
      ["end"],
    ]);

    logged = [];
    const hanging = previewOf(
      ({ Given, After }) => {
        Given("a cart", passes);
        After({ timeout: 20 }, never);
      },
      { hook: 30 },
    );
    await (await hanging.play(empty)).leave();
    const project = previewOf(
      ({ Given, After }) => {
        Given("a cart", passes);
        After({ timeout: "@slow" }, never);
      },
      { hook: 30 },
    );
    await (await project.play(empty)).leave();
    const messages = logged.flatMap(([kind, value]) =>
      kind === "error" ? [(value as Error).message] : [],
    );
    expect(messages).toEqual(
      [20, 30].map(
        (ms) =>
          `Hook timed out in ${String(ms)}ms.\nIf this is a long-running hook, give it a timeout option or configure it globally with defineSupport's timeouts.`,
      ),
    );
  });

  test("rendered again as it is (its args changed, no play): that render's cleanup, the first Storybook runs, ends the scenario", async () => {
    const after = vi.fn();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", passes);
      After(() => {
        after();
      });
    });
    const { context, leave } = await preview.play(empty);
    const again = preview.enterStory({ ...context });
    const another = preview.enterStory({ ...context, id: "another" });
    await another();
    expect(after).not.toHaveBeenCalled();
    await again();
    await leave();
    expect(after).toHaveBeenCalledTimes(1);
  });

  test("while BeforeAll runs: its play ends at once, no scenario run, nothing to wait for", async () => {
    const step = vi.fn();
    const abort = new AbortController();
    const preview = previewOf(({ Given, BeforeAll }) => {
      BeforeAll(() => {
        abort.abort();
        return never();
      });
      Given("a cart", () => {
        step();
      });
    });
    const played = await within(
      300,
      preview.play(empty, { abortSignal: abort.signal }),
    );
    expect(played).not.toBe(hung);
    await (played as Awaited<ReturnType<typeof preview.play>>).leave();
    expect(step).not.toHaveBeenCalled();
  });

  test("steps that never end (an AfterStep hook that hangs) are waited for an After hook's time, no longer", async () => {
    const preview = previewOf(
      ({ Given, AfterStep }) => {
        Given("a cart", passes);
        AfterStep(never);
      },
      { hook: 50 },
    );
    const context: StoryContextLike = {
      abortSignal: new AbortController().signal,
      id: "hung",
    };
    const leave = preview.enterStory(context);
    void preview.runScenario(feature, empty, context, (_info, run) => run());
    await wait(30);
    expect(await within(400, leave())).not.toBe(hung);
  });
});
