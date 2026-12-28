// A scenario whose test is cancelled (`../feature.ts`), left running as Vitest leaves it: the file's
// `afterEach` waits for it, After hooks included, then fails the test with what really failed
// (`test.fails`: thrown after the test's body, nothing in it can catch it; the test after it checks
// which error it was).
import { describe, expect, test, type TestContext } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import type { Host } from "../../platform/host.ts";
import { After, defineSupport, Given } from "../../support/defineSupport.ts";
import { featureRuntime } from "../feature.ts";
import { keepVitestRunner } from "../vitestRunner.ts";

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
const order: string[] = [];

describe("a feature's cancelled tests", () => {
  const { runScenario } = featureRuntime(host)({
    feature: {
      cwd: "/project",
      uri,
      gherkin,
      options: { dryRun: false, strict: true, worldParameters: {} },
    },
    importSupport: () => {
      defineSupport();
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
  const run = (line: number, signal: AbortSignal) =>
    runScenario(line, {
      tags: [],
      signal,
      skip: () => {
        throw new Error("skipped");
      },
    });
  /** Leaves the scenario at `line` running in its test, cancelled, as Vitest does. */
  const leave = async (line: number) => {
    order.length = 0;
    const cancel = new AbortController();
    run(line, cancel.signal).catch(() => undefined);
    await wait(10);
    cancel.abort(new Error("cancelled"));
    expect(order).toEqual([]);
  };

  test("one that ends well", () => leave(endingWell));

  test("one that fails with the cancel alone", async () => {
    expect(order).toEqual(["step", "After"]);
    await leave(cancelled);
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
    expect.soft(order).toEqual(["step", "After"]);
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
      await run(failing, context.signal);
    },
  );

  test("that error once", () => {
    expect(errors).toEqual(["the step's own"]);
  });

  test("cancelled before: nothing runs, the cancel's reason thrown as it is", async () => {
    order.length = 0;
    const reason = new Error("cancelled");
    await expect(run(endingWell, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    );
    expect(order).toEqual([]);
  });
});
