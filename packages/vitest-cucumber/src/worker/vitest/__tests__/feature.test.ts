// A test the host declares (`../feature.ts`' `hostTest`): what it does around its scenario timed, a
// part at a time, what its `around` does never. And one that's cancelled, left running as Vitest leaves
// it: the file's `afterEach` waits for it, After hooks included, then fails the test with what really
// failed (`test.fails`: thrown after the test's body, nothing in it can catch it; the test after it
// checks which error it was).
import { describe, expect, test, type TestContext } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import type { Host } from "../../platform/host.ts";
import { After, defineSupport, Given } from "../../support/defineSupport.ts";
import { featureRuntime, type HostTest } from "../feature.ts";
import { keepVitestRunner, vitestRunner } from "../vitestRunner.ts";

keepVitestRunner();

const uri = "features/cart.feature";
const { gherkin } = planOf(
  `Feature: Cart

  Scenario: Ending well
    Given a step that ends well

  Scenario: Cancelled
    Given a step that throws its signal's reason

  @failing
  Scenario: Its After hook failing
    Given a step that throws its signal's reason

  Scenario: Failing
    Given a step that fails

  Scenario: Skipped
    Given a step that is skipped
`,
  uri,
  "en",
);
if (!gherkin) {
  throw new Error("the feature has no plan");
}
/** The scenarios' lines. */
const endingWell = 3;
const cancelled = 6;
const afterFailing = 10;
const failing = 13;
const skipped = 16;
/** The limit of each hook and of each of the host's parts. */
const hook = 200;

/** A host whose calls are each at a line of `features/steps.ts`. */
const host: Host = {
  environment: {},
  locate: () => (stacks) =>
    Promise.resolve(
      stacks.map((_, index) => ({
        uri: "features/steps.ts",
        line: index + 1,
        column: 1,
      })),
    ),
  warn: () => {},
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const never = () => new Promise<never>(() => undefined);
const order: string[] = [];

describe("a host's tests", () => {
  const { hostTest } = featureRuntime(host)({
    feature: {
      cwd: "/project",
      uri,
      gherkin,
      options: { dryRun: false, strict: true, worldParameters: {} },
    },
    importSupport: () => {
      defineSupport((sb) => sb.timeouts({ hook }));
      Given("a step that ends well", async () => {
        await wait(30);
        order.push("step");
      });
      Given("a step that throws its signal's reason", async ({ signal }) => {
        await wait(30);
        order.push("step");
        signal.throwIfAborted();
      });
      Given("a step that fails", () => {
        throw new Error("the step's own");
      });
      Given("a step that is skipped", async () => {
        await wait(30);
        return "skipped" as const;
      });
      After(async () => {
        await wait(30);
        order.push("After");
      });
      After({ tags: "@failing" }, async () => {
        await wait(30);
        order.push("failing After");
        throw new Error("the After hook's own");
      });
      return Promise.resolve();
    },
  });
  /** Runs `body` as a test's, `signal` its cancel. */
  const run = (signal: AbortSignal, body: (test: HostTest) => Promise<void>) =>
    hostTest(
      {
        signal,
        skip: (note?: unknown) => {
          throw new Error(`skip: ${String(note)}`);
        },
        task: { tags: [] },
      },
      body,
    );
  const runScenario = (line: number, signal: AbortSignal) =>
    run(signal, (test) => test.runScenario(line));
  /** Leaves the scenario at `line` running in its test, cancelled, as Vitest does. */
  const leave = async (line: number) => {
    order.length = 0;
    const cancel = new AbortController();
    runScenario(line, cancel.signal).catch(() => undefined);
    await wait(10);
    cancel.abort(new Error("cancelled"));
    expect(order).toEqual([]);
  };

  test("one that ends well", () => leave(endingWell));

  test("one that fails with the cancel alone", async () => {
    expect(order).toEqual(["step", "After"]);
    await leave(cancelled);
  });

  test("one that is skipped", async () => {
    expect(order).toEqual(["step", "After"]);
    await leave(skipped);
  });

  /** The errors of the test that failed last. */
  let errors: string[] | undefined;
  /** Keeps a failing test's errors as it ends: `test.fails` then drops them. */
  const keepErrors = ({ task, onTestFinished }: TestContext) => {
    errors = undefined;
    onTestFinished(() => {
      errors = task.result?.errors?.map(({ message }) => message);
    });
  };

  test.fails("one whose After hook fails: its test's", async (context) => {
    keepErrors(context);
    expect.soft(order).toEqual(["After"]);
    await leave(afterFailing);
  });

  test("the After hook's error alone, once it ran", () => {
    expect(errors).toEqual(["the After hook's own"]);
    expect(order).toEqual(["step", "failing After"]);
  });

  test.fails(
    "not cancelled: its test fails with its error",
    async (context) => {
      keepErrors(context);
      await runScenario(failing, context.signal);
    },
  );

  test("that error once", () => {
    expect(errors).toEqual(["the step's own"]);
  });

  test("cancelled before: nothing runs, the cancel's reason thrown as it is", async () => {
    order.length = 0;
    const reason = new Error("cancelled");
    await expect(
      runScenario(endingWell, AbortSignal.abort(reason)),
    ).rejects.toBe(reason);
    expect(order).toEqual([]);
  });

  test.fails(
    "cancelled in a part before its scenario: waited for, its own error its test's",
    async (context) => {
      keepErrors(context);
      order.length = 0;
      const cancel = new AbortController();
      run(cancel.signal, async ({ timed, runScenario: scenario }) => {
        await timed("Loaders", async () => {
          await wait(50);
          order.push("loaded");
          throw new Error("the loader's own");
        });
        await scenario(endingWell);
      }).catch(() => undefined);
      await wait(10);
      cancel.abort(new Error("cancelled"));
      expect.soft(order).toEqual([]);
    },
  );

  test("the part's error alone, no scenario run", () => {
    expect(errors).toEqual(["the loader's own"]);
    expect(order).toEqual(["loaded"]);
  });

  describe("their timed parts", () => {
    /** What `body` fails with. */
    const failureOf = async (
      body: (test: HostTest) => Promise<void>,
      signal = new AbortController().signal,
    ) => {
      const error = await run(signal, body).then(
        () => undefined,
        (thrown: unknown) => thrown as Error,
      );
      // One that passes, the last: else the file's `afterEach` fails this test with `body`'s error.
      await run(new AbortController().signal, () => Promise.resolve());
      return error;
    };
    const timedOut = (name: string, waiting = "") =>
      `${name} timed out in ${String(hook)}ms${waiting}.\nIf this takes long, configure its limit with "hookTimeout".`;

    test("each has a hook's limit of its own, the scenario its own ones; what `around` does is never timed", async ({
      signal,
    }) => {
      order.length = 0;
      await run(signal, async ({ timed, runScenario: scenario }) => {
        await timed("Loaders", () => wait(130));
        await timed("beforeEach", () => wait(130));
        await scenario(endingWell, async (_, code) => {
          await wait(hook + 50);
          await code();
        });
        await timed("afterEach", () => wait(130));
      });
      expect(order).toEqual(["step", "After"]);
    });

    test("one that fails, or runs out of its time: the test's signal aborts, nothing of it starts after", async () => {
      const own = new Error("its own");
      for (const [part, message] of [
        [() => Promise.reject(own), own.message],
        [never, timedOut("Loaders")],
      ] as const) {
        order.length = 0;
        const later: unknown[] = [];
        let reason: unknown;
        const error = await failureOf(
          async ({ signal, timed, runScenario: scenario }) => {
            await timed("Loaders", part).catch(() => undefined);
            reason = signal.reason;
            for (const next of [
              () => timed("Render", () => void order.push("rendered")),
              () => scenario(endingWell),
            ]) {
              await next().catch((thrown: unknown) => later.push(thrown));
            }
            throw reason;
          },
        );
        expect(error?.message).toBe(message);
        expect(later).toEqual([reason, reason]);
        expect(later[0]).toBe(reason);
        expect(order).toEqual([]);
      }
    });

    test("cancelled: waited for within its limit, then the cancel's reason, or its own error", async () => {
      const reason = new Error("cancelled");
      for (const [part, message] of [
        [() => wait(50), reason.message],
        [
          () => wait(50).then(() => Promise.reject(new Error("its own"))),
          "its own",
        ],
        [never, timedOut("Loaders")],
      ] as const) {
        const cancel = new AbortController();
        const failing = failureOf(
          ({ timed }) => timed("Loaders", part),
          cancel.signal,
        );
        await wait(10);
        cancel.abort(reason);
        expect((await failing)?.message).toBe(message);
      }
    });

    test("a page's action: named in its part's timeout, the error of one that was due shown instead; the runner's deadline put back", async () => {
      const runner = vitestRunner();
      const before = runner._deadline;
      const waiting = await failureOf(({ timed }) =>
        timed("beforeEach", () => {
          runner._deadline
            ?.track("click", never(), 5_000)
            .catch(() => undefined);
          return never();
        }),
      );
      expect(waiting?.message).toBe(
        timedOut("beforeEach", " while waiting for click"),
      );
      const due = await failureOf(({ timed }) =>
        timed("beforeEach", () =>
          runner._deadline?.track(
            "click",
            wait(hook + 50).then(() => {
              throw new Error("the click's own");
            }),
            1,
          ),
        ),
      );
      expect(due?.message).toBe("the click's own");
      expect(runner._deadline).toBe(before);
    });
  });
});
