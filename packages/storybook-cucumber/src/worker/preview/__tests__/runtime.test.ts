import { defineSupport } from "@lotun/vitest-cucumber";
import type {
  Feature,
  VitestTimeouts,
} from "@lotun/vitest-cucumber/internal/platform";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import type { StoryContextLike } from "../../story.ts";
import { previewRuntime } from "../runtime.ts";

/** What the console got, in order: a group's label, an error, a group's end. */
let logged: unknown[][];

beforeEach(() => {
  logged = [];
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

/** The project's Vitest settings, but what a test sets. */
const settings: VitestTimeouts = {
  testTimeout: 15_000,
  hookTimeout: 30_000,
  tags: [
    { name: "@slow", timeout: 60 },
    { name: "@none", timeout: 0 },
  ],
};

/**
 * A preview's runtime whose support code is `define`'s calls (none without it: the preset's
 * module not served), its default limits `timeouts`, its project's Vitest settings `vitest`, how often it was loaded, and a story playing a scenario on it: its steps as
 * the Interactions panel has them (`✓`, `✗`), what its play threw.
 */
const previewOf = (
  define?: (support: Support) => void,
  timeouts?: { hook?: number | string; step?: number | string },
  vitest: Partial<VitestTimeouts> | { error: string } = {},
) => {
  let loads = 0;
  const runtime = previewRuntime({
    support: () =>
      Promise.resolve(
        define && {
          run: feature,
          vitest: "error" in vitest ? vitest : { ...settings, ...vitest },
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
    const leave = () => runtime.ended(context);
    await runtime
      .runScenario(feature, line, context)
      .catch((error: unknown) => {
        thrown = error;
      });
    return { steps, thrown, context, leave };
  };
  return {
    ...runtime,
    play,
    loads: () => loads,
  };
};

const passes = () => {};
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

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

describe("limits, the project's Vitest settings", () => {
  const never = () => new Promise<void>(() => {});
  const messageOf = ({ thrown }: { thrown: unknown }) =>
    (thrown as Error | undefined)?.message.split("\n")[0];

  test("the steps share `testTimeout`, a scenario's tag's timeout instead; `.timeouts()`' step before it", async () => {
    const hangs = ({ Given }: Support) => {
      Given("a cart", never);
    };
    const preview = previewOf(hangs, undefined, { testTimeout: 30 });
    expect(messageOf(await preview.play(empty))).toBe(
      "Scenario timed out in 30ms.",
    );
    expect(
      messageOf(await preview.play(empty, { tags: ["test", "@slow"] })),
    ).toBe("Scenario timed out in 60ms.");
    expect(messageOf(await previewOf(hangs, { step: 20 }).play(empty))).toBe(
      "Step timed out in 20ms.",
    );
  });

  test("a hook: its own, a number or a tag's name, else the project's, else `hookTimeout`; BeforeAll's too", async () => {
    const hanging =
      (method: "Before" | "BeforeAll", timeout?: number | string) =>
      (support: Support) => {
        support.Given("a cart", passes);
        const options = timeout === undefined ? {} : { timeout };
        if (method === "Before") {
          support.Before(options, never);
        } else {
          support.BeforeAll(options, never);
        }
      };
    const hookTimeout = 40;
    for (const [preview, ms] of [
      [previewOf(hanging("Before", 20), { hook: 30 }), 20],
      [previewOf(hanging("Before", "@slow"), { hook: 30 }), 60],
      [previewOf(hanging("Before"), { hook: 30 }), 30],
      [previewOf(hanging("Before"), undefined, { hookTimeout }), 40],
      [previewOf(hanging("BeforeAll"), undefined, { hookTimeout }), 40],
    ] as const) {
      expect(((await preview.play(empty)).thrown as Error).message).toBe(
        `Hook timed out in ${String(ms)}ms.\nIf this is a long-running hook, give it a timeout option or configure it globally with "hookTimeout".`,
      );
    }
  });

  test("a tag's name with no such tag, a definition's or the project's default: each story's error, nothing run", async () => {
    const ran: string[] = [];
    const support = ({ Given, Before }: Support) => {
      Given("a cart", () => {
        ran.push("a cart");
      });
      Before({ timeout: "@slow" }, passes);
    };
    for (const [preview, what] of [
      [previewOf(support, undefined, { tags: [] }), "Before's timeout option"],
      [previewOf(support, { step: "@slow" }, { tags: [] }), "timeouts' step"],
    ] as const) {
      for (const line of [empty, empty]) {
        expect(messageOf(await preview.play(line))).toBe(
          `[@lotun/vitest-cucumber] ${what} "@slow" should be a tag with a timeout.`,
        );
      }
    }
    expect(ran).toEqual([]);
  });

  test("none: `0`, a tag's `0`, and `Infinity`, `null` in the page (JSON)", async () => {
    const slow = () => new Promise<void>((resolve) => setTimeout(resolve, 40));
    const none = null as unknown as number;
    for (const [vitest, tags] of [
      [{ testTimeout: 0, hookTimeout: 0 }, []],
      [{ testTimeout: none, hookTimeout: none }, []],
      [{ testTimeout: 20, hookTimeout: 0 }, ["@none"]],
    ] as const) {
      const preview = previewOf(
        ({ Given, Before }) => {
          Before(slow);
          Given("a cart", slow);
        },
        undefined,
        vitest,
      );
      expect(await preview.play(empty, { tags })).toMatchObject({
        thrown: undefined,
      });
    }
  });

  test("a step the panel holds past its limits: none of that time counts, each limit whole once it goes on", async () => {
    const preview = previewOf(
      ({ Given }) => {
        Given("a cart", () => wait(30));
        Given("a card", () => wait(30));
      },
      { step: 100 },
      { testTimeout: 100 },
    );
    const held: StoryContextLike["step"] = async (_label, code) => {
      await wait(200);
      await code();
      await wait(200);
    };
    expect(await preview.play(paying, { step: held })).toMatchObject({
      thrown: undefined,
    });
  });

  test("not read (`storybook dev`): main's error each story's, no support code loaded", async () => {
    const error = "[@lotun/storybook-cucumber] no Vitest config found";
    const preview = previewOf(
      ({ Given }) => {
        Given("a cart", passes);
      },
      undefined,
      { error },
    );
    for (const line of [paying, empty]) {
      const { thrown, steps } = await preview.play(line);
      expect(thrown).toMatchObject({
        message: error,
        stack: `Error: ${error}`,
      });
      expect(steps).toEqual([]);
    }
    expect(preview.loads()).toBe(0);
  });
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

test("AfterAll waits for a scenario still running, cancelled or not: its After hooks first", async () => {
  for (const [cancelled, status] of [
    [false, "PASSED"],
    [true, "SKIPPED"],
  ] as const) {
    const ran: string[] = [];
    const preview = previewOf(({ Given, After, AfterAll }) => {
      Given("a cart", () => wait(50));
      After(({ result }) => {
        ran.push(`After ${result.status}`);
      });
      AfterAll(() => {
        ran.push("AfterAll");
      });
    });
    const abort = new AbortController();
    const played = preview.play(empty, { abortSignal: abort.signal });
    await wait(20);
    const ended = preview.afterAll();
    // As Storybook does it: only once the AfterAll hooks are asked for.
    if (cancelled) {
      abort.abort();
    }
    await ended;
    expect(ran).toEqual([`After ${status}`, "AfterAll"]);
    await played;
  }
});

test("a failed step: its error thrown, as the console draws it, logged in a console group named after the scenario", async () => {
  const error = new Error("no card", { cause: new Error("no bank") });
  const preview = previewOf(({ Given }) => {
    Given("a cart", passes);
    Given("a card", () => {
      throw error;
    });
  });
  const { steps, thrown } = await preview.play(paying);
  expect(steps).toEqual(["✓ Given a cart", "✗ And a card"]);
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown).toMatchObject({
    message: "no card",
    cause: { message: "no bank" },
  });
  expect((thrown as Error).stack).toContain("runtime.test.ts");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", thrown],
    ["end"],
  ]);
});

test("several failures: one error that counts them, without a stack, logged in the group before each of them", async () => {
  const preview = previewOf(({ Given, AfterStep }) => {
    Given("a cart", () => {
      throw new Error("no cart");
    });
    AfterStep(() => {
      throw new Error("no receipt");
    });
  });
  const { thrown } = await preview.play(empty);
  expect(thrown).toMatchObject({
    message: "the scenario failed with 2 errors",
    stack: "Error: the scenario failed with 2 errors",
  });
  expect(logged).toEqual([
    ["group", "Scenario: Empty"],
    [
      "error",
      expect.objectContaining({ message: "the scenario failed with 2 errors" }),
    ],
    ["error", expect.objectContaining({ message: "no cart" })],
    ["error", expect.objectContaining({ message: "no receipt" })],
    ["end"],
  ]);
});

test("a skipped scenario passes, its skip a note among the story's steps", async () => {
  const preview = previewOf(({ Given }) => {
    Given("a cart", ({ scenario }) => scenario.skip("no stock"));
  });
  expect(await preview.play(empty)).toMatchObject({
    steps: [
      "✓ Given a cart",
      "✓ Skipped: skipped step: Given a cart (no stock)",
    ],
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
  await expect(preview.beforeAll()).rejects.toThrow("no server");
  for (const line of [paying, empty]) {
    expect(await preview.play(line)).toMatchObject({
      steps: ["✗ BeforeAll"],
      thrown: { message: "no server" },
    });
  }
  expect(ran).toBe(1);
  // Each story's: the project's `beforeAll` logs nothing.
  expect(logged.filter(([kind]) => kind === "group")).toEqual([
    ["group", "BeforeAll"],
    ["group", "BeforeAll"],
  ]);
});

test("a failed AfterAll hook: its error thrown, logged in its console group, the hooks after it skipped", async () => {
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
  await expect(preview.afterAll()).rejects.toThrow("no cleanup");
  expect(skipped).not.toHaveBeenCalled();
  expect(logged).toEqual([
    ["group", "AfterAll"],
    ["error", expect.objectContaining({ message: "no cleanup" })],
    ["end"],
  ]);
});

test("a support file that throws as it's imported: each story's failure, an AggregateError's members logged in its console group, the files imported once", async () => {
  const preview = previewOf(() => {
    throw new AggregateError(
      [new Error("first"), new Error("second")],
      "two failed to load",
    );
  });
  const { steps, thrown } = await preview.play(paying);
  expect(steps).toEqual([]);
  const failure = { message: "two failed to load" };
  expect(thrown).toMatchObject(failure);
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", expect.objectContaining({ message: "two failed to load" })],
    ["error", expect.objectContaining({ message: "first" })],
    ["error", expect.objectContaining({ message: "second" })],
    ["end"],
  ]);
  expect((await preview.play(empty)).thrown).toMatchObject(failure);
  expect(preview.loads()).toBe(1);
  logged.length = 0;
  await expect(preview.beforeAll()).rejects.toMatchObject(failure);
  expect(logged).toEqual([]);
});

test("without the preset's support module: the addon's error asking to report it, the story's failure", async () => {
  const { thrown } = await previewOf().play(paying);
  expect((thrown as Error).message).toBe(
    "[@lotun/storybook-cucumber] the preview's support code isn't served by the addon's preset (a bug in @lotun/storybook-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)",
  );
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", thrown],
    ["end"],
  ]);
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

describe("After hooks", () => {
  test("run in the play, right after the steps, each waited for: the play ends after them", async () => {
    const ran: string[] = [];
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", () => {
        ran.push("step");
      });
      After(() => {
        ran.push("After 1");
      });
      After(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        ran.push("After 2");
      });
    });
    const { steps, thrown } = await preview.play(empty);
    expect(ran).toEqual(["step", "After 2", "After 1"]);
    // No row of theirs in the Interactions panel.
    expect(steps).toEqual(["✓ Given a cart"]);
    expect(thrown).toBeUndefined();
    expect(logged).toEqual([]);
  });

  test("one that fails fails the story, with its step's failure if one failed too", async () => {
    const failing = (step: () => void) =>
      previewOf(({ Given, After }) => {
        Given("a cart", step);
        After(() => {
          throw new Error("boom");
        });
      });
    const alone = await failing(passes).play(empty);
    expect(alone.thrown).toMatchObject({ message: "boom" });
    expect(alone.steps).toEqual(["✓ Given a cart"]);
    expect(logged).toEqual([
      ["group", "Scenario: Empty"],
      ["error", alone.thrown],
      ["end"],
    ]);
    logged.length = 0;
    const both = await failing(() => {
      throw new Error("the step's");
    }).play(empty);
    expect(both.thrown).toMatchObject({
      message: "the scenario failed with 2 errors",
    });
    expect(logged.map(([, value]) => value)).toMatchObject([
      "Scenario: Empty",
      { message: "the scenario failed with 2 errors" },
      { message: "the step's" },
      { message: "boom" },
      undefined,
    ]);
  });
});

describe("a story left", () => {
  const never = () => new Promise<void>(() => undefined);
  const hung = Symbol("hung");
  const within = <T>(ms: number, promise: Promise<T>) =>
    Promise.race([promise, wait(ms).then(() => hung)]);

  test("as its step runs: the step's signal aborts, its After hooks run once it ended, in its play; leaving it waits for them", async () => {
    const ran: string[] = [];
    const abort = new AbortController();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", ({ signal }) => {
        signal.addEventListener("abort", () => ran.push("aborted"));
        setTimeout(() => {
          abort.abort();
        }, 10);
        return wait(700).then(() => {
          ran.push("ended");
        });
      });
      After(async () => {
        await wait(20);
        ran.push("After");
      });
    });
    const played = preview.play(empty, { abortSignal: abort.signal });
    await vi.waitFor(() => {
      expect(ran).toEqual(["aborted"]);
    });
    await preview.ended({ abortSignal: abort.signal });
    expect(ran).toEqual(["aborted", "ended", "After"]);
    const { steps, thrown } = await played;
    expect(steps).toEqual(["✗ Given a cart"]);
    // Its abort, no failure of the scenario's: Storybook's panel then holds the next play's steps.
    expect(thrown).toBe(abort.signal.reason);
  });

  test("as the panel holds a step: the step's code never runs, the After hooks do, and the play ends", async () => {
    const ran: string[] = [];
    const abort = new AbortController();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", () => {
        ran.push("step");
      });
      After(() => {
        ran.push("After");
      });
    });
    const played = preview.play(empty, {
      abortSignal: abort.signal,
      step: () => {
        setTimeout(() => {
          abort.abort();
        }, 10);
        return never();
      },
    });
    expect(await within(1000, played)).not.toBe(hung);
    expect(ran).toEqual(["After"]);
  });

  test("as the panel holds a skipped scenario's note: nothing more to wait for, and the play ends", async () => {
    const abort = new AbortController();
    const preview = previewOf(({ Given }) => {
      Given("a cart", ({ scenario }) => scenario.skip());
    });
    const played = preview.play(empty, {
      abortSignal: abort.signal,
      step: async (label, code) => {
        if (!label.startsWith("Skipped")) {
          return code();
        }
        setTimeout(() => {
          abort.abort();
        }, 10);
        return never();
      },
    });
    expect(await within(1000, played)).toMatchObject({
      thrown: abort.signal.reason as unknown,
    });
    const left = preview.ended({ abortSignal: abort.signal });
    expect(await within(50, left)).not.toBe(hung);
  });

  test("once its scenario ended: nothing to wait for, no hook runs again", async () => {
    const after = vi.fn();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", passes);
      After(() => {
        after();
      });
    });
    const { leave } = await preview.play(empty);
    expect(await within(50, leave())).not.toBe(hung);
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

  test("an After hook that hangs: waited for until its limit", async () => {
    const abort = new AbortController();
    const preview = previewOf(({ Given, After }) => {
      Given("a cart", () => {
        abort.abort();
      });
      After({ timeout: 50 }, never);
    });
    const played = preview.play(empty, { abortSignal: abort.signal });
    await wait(20);
    const left = { abortSignal: abort.signal };
    expect(await within(10, preview.ended(left))).toBe(hung);
    expect(await within(1000, preview.ended(left))).not.toBe(hung);
    await played;
  });
});
