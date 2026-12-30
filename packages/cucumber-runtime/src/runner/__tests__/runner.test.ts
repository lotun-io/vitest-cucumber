import { World } from "@cucumber/cucumber";
import {
  AttachmentContentEncoding,
  type GherkinDocument,
  type Pickle,
  type PickleStep,
  type TestStepResult,
  TestStepResultStatus,
} from "@cucumber/messages";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type FeatureGherkin,
  gherkinOf as gherkinAt,
} from "../../__tests__/gherkinOf.ts";
import {
  conventionsWith,
  pluginSettings,
  presetConventions,
} from "../../__tests__/presets.ts";
import { managerOf } from "../../cucumber/attachmentManager.ts";
import { DataTable } from "../../cucumber/dataTable.ts";
import { World as RuntimeWorld } from "../../cucumber/world.ts";
import { variableScope } from "../../environment/scope.ts";
import { currentTimers } from "../../environment/timers.ts";
import { createPreset } from "../../presets/presets.ts";
import type { Around, ScenarioInfo } from "../../types/around.ts";
import type {
  InvocationResult,
  InvocationScenario,
} from "../../types/convention.ts";
import type { DocString } from "../../types/docString.ts";
import type { Query, RunFailure } from "../../types/query.ts";
import type { RunOptions } from "../../types/run.ts";
import type { RuntimeEnvironment } from "../../types/runtimeEnvironment.ts";
import type { Code, SupportCall } from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { IdGenerator } from "../../utils/idGenerator.ts";
import {
  createRuntime as newRuntime,
  type Runtime,
  type RuntimeOptions,
} from "../runner.ts";

const uri = "features/a.feature";

/** What a test may give of a runtime's conventions and settings (each else the default below). */
type Setup = Partial<Pick<RuntimeOptions, "conventions" | "settings">>;
/**
 * A runtime, as `createRuntime` makes it: both presets' conventions and the plugin's preset's
 * settings, unless given.
 */
const createRuntime = (options: Omit<RuntimeOptions, keyof Setup> & Setup) =>
  newRuntime({
    conventions: presetConventions(),
    settings: pluginSettings(),
    ...options,
  });

const gherkinOf = (source: string): FeatureGherkin => gherkinAt(source, uri);

const at = { uri: "features/steps.ts", line: 1, column: 1 };
/** A call of cucumber's API: its code gets the World as `this`, cucumber's arguments, its callback. */
const call = (method: string, ...args: unknown[]): SupportCall => ({
  method,
  args,
  location: at,
  convention: "@cucumber/cucumber",
});
/** A call whose code takes the World (a test run hook's: the run's context) as its first argument too. */
const lotun = (method: string, ...args: unknown[]): SupportCall => ({
  ...call(method, ...args),
  convention: "@lotun/vitest-cucumber",
});

/**
 * A runtime of `calls`, first a `makeContext` and a `makeWorld` call as a project's `defineSupport` makes
 * cucumber's (unless `calls` has its own): the context `{ parameters }`, the World cucumber's
 * `World` (its parameters a clone of the context's), its attachments cucumber's attachment manager
 * on the runtime's `attach`; with a test's conventions and settings, if any (`Setup`).
 */
const runnerOf = (
  calls: SupportCall[],
  options: Partial<RunOptions> = {},
  environment: RuntimeEnvironment = {},
  setup: Setup = {},
) => {
  const has = (method: string) => calls.some((made) => made.method === method);
  const runtime: Runtime = createRuntime({
    calls: [
      ...(has("makeContext")
        ? []
        : [
            lotun("makeContext", ({ parameters }: { parameters: unknown }) => ({
              parameters,
            })),
          ]),
      ...(has("makeWorld")
        ? []
        : [
            lotun(
              "makeWorld",
              ({
                context,
              }: {
                context: { parameters?: unknown } | undefined;
              }) =>
                new World({
                  parameters: structuredClone(context?.parameters),
                  ...managerOf(runtime.attach),
                }),
            ),
          ]),
      ...calls,
    ],
    newId: IdGenerator.incrementing(),
    options,
    environment,
    ...setup,
  });
  return runtime;
};

/** What was thrown behind each of `failures`. */
const valuesOf = (failures: readonly RunFailure[] | undefined) =>
  failures?.map(({ value }) => value);

/**
 * A scenario run's step results, as `<text>: <status>` (hooks as `hook`): its own messages' (its
 * pickle's step texts its query's, from its context).
 */
const statusesOf = (query: Query) =>
  query
    .envelopes()
    .flatMap(({ testStepFinished }) =>
      testStepFinished
        ? [
            `${query.pickleStepOf(testStepFinished.testStepId)?.text ?? "hook"}: ${testStepFinished.testStepResult.status}`,
          ]
        : [],
    );

/** The arguments of a runner's `scenario` for `feature`'s pickle `index`. */
const scenario = (feature: FeatureGherkin, index = 0) => ({
  gherkinDocument: feature.document,
  pickle: feature.pickles[index] as Pickle,
});

describe("a scenario", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When it fails
    Then a later step
`);

  test("After's `error`: the scenario's first, whatever failed: a maker, a hook, a step, another After hook", async () => {
    const failing = (name: string) => () => {
      throw new Error(name);
    };
    const passing = () => undefined;
    const errorWith = async (...calls: SupportCall[]) => {
      const heard: unknown[] = [];
      const runner = runnerOf(
        [
          call("After", ({ error }: { error?: unknown }) => {
            heard.push(error instanceof Error ? error.message : error);
          }),
          call("Given", "a step", passing),
          call("Then", "a later step", passing),
          ...calls,
        ],
        {},
        {},
        // Cucumber's: the After hooks left run after one that failed.
        { settings: createPreset("@cucumber/cucumber").settings },
      );
      await runner.runScenario({ ...scenario(feature) });
      return heard;
    };
    const it = call("When", "it fails", passing);
    const step = call("When", "it fails", failing("step"));
    for (const kind of ["Before", "BeforeStep", "AfterStep", "After"]) {
      expect(await errorWith(it, call(kind, failing(kind)))).toEqual([kind]);
    }
    expect(await errorWith(it)).toEqual([undefined]);
    // The first of several.
    expect(await errorWith(step, call("After", failing("later")))).toEqual([
      "step",
    ]);
    // An extension's World that fails: the After hook of one whose World was made gets it.
    const [made, other] = [{}, {}];
    const heard: unknown[] = [];
    await runnerOf([
      { ...lotun("makeWorld", passing), builder: made },
      {
        ...lotun("After", ({ result }: { result: InvocationResult }) => {
          heard.push(...result.errors.map(({ message }) => message));
        }),
        builder: made,
      },
      { ...lotun("makeWorld", failing("World")), builder: other },
    ]).runScenario({ ...scenario(feature) });
    expect(heard).toEqual(["World"]);
  });

  test("the plugin's hooks' `result`: the status and every error, the scenario's in After, the step's in AfterStep (none: it didn't run)", async () => {
    const seen: unknown[] = [];
    const failing = (thrown: unknown) => () => {
      throw thrown;
    };
    const step = new Error("step");
    const afterStep = { code: 1 };
    const note =
      (kind: string) =>
      ({ result }: { result?: InvocationResult }) => {
        seen.push([kind, result]);
      };
    const runWith = async (...calls: SupportCall[]) => {
      seen.length = 0;
      await runnerOf(
        [
          lotun("After", note("After")),
          lotun("AfterStep", note("AfterStep")),
          lotun("Given", "a step", () => undefined),
          lotun("Then", "a later step", () => undefined),
          ...calls,
        ],
        {},
        {},
        // Cucumber's: the hooks left run after one that failed.
        { settings: createPreset("@cucumber/cucumber").settings },
      ).runScenario({ ...scenario(feature) });
      return [...seen];
    };
    const passed = { status: "PASSED", errors: [] };
    expect(await runWith(lotun("When", "it fails", () => undefined))).toEqual([
      ["AfterStep", passed],
      ["AfterStep", passed],
      ["AfterStep", passed],
      ["After", passed],
    ]);
    // Not only the first; what isn't an error is one with its text, the value its cause.
    const thrownObject = new Error("Thrown value: { code: 1 }", {
      cause: afterStep,
    });
    const thrownUndefined = new Error("Thrown value: undefined", {
      cause: undefined,
    });
    const several = await runWith(
      lotun("When", "it fails", failing(step)),
      lotun(
        "AfterStep",
        { tags: "not @none" },
        ({ step: own }: { step: UserStep }) => {
          if (own.pickle.text === "it fails") {
            failing(afterStep)();
          }
        },
      ),
      lotun("After", failing(undefined)),
    );
    expect(several).toEqual([
      ["AfterStep", passed],
      ["AfterStep", { status: "FAILED", errors: [step] }],
      [
        "After",
        { status: "FAILED", errors: [step, thrownObject, thrownUndefined] },
      ],
    ]);
    // The step's own error itself, and one wrapper for a value, whichever hook reads it.
    const [ofStep, ofScenario] = (several as [string, InvocationResult][])
      .slice(1)
      .map(([, { errors }]) => errors);
    expect(ofStep?.[0]).toBe(step);
    expect(ofScenario?.[0]).toBe(step);
    expect(ofScenario?.[1]?.cause).toBe(afterStep);
    expect(ofScenario?.[1]?.stack).toBe("Error: Thrown value: { code: 1 }");
    // Skipped by a BeforeStep hook: no result of the step, the scenario's the skip.
    expect(
      await runWith(
        lotun("When", "it fails", () => undefined),
        lotun("BeforeStep", ({ scenario: { skip } }: UserScenario) => skip()),
      ),
    ).toEqual([
      ["AfterStep", undefined],
      ["After", { status: "SKIPPED", errors: [new Error("scenario skipped")] }],
    ]);
  });

  test("its messages in cucumber's order; after a failure, steps skipped, After hooks still run", async () => {
    const order: string[] = [];
    const failure = new Error("it failed");
    const runner = runnerOf([
      call("Before", () => void order.push("Before")),
      call(
        "After",
        function (
          this: unknown,
          { result, error }: { result?: { status: string }; error?: unknown },
        ) {
          order.push(
            `After ${String(result?.status)} ${error === failure ? "error" : "no error"}`,
          );
        },
      ),
      call("Given", "a step", () => void order.push("step")),
      call("When", "it fails", () => {
        throw failure;
      }),
      call("Then", "a later step", () => void order.push("never")),
    ]);
    const run = await runner.runScenario({ ...scenario(feature) });
    // An After hook's `error` stays the failing step's, a step skipped after it (not cucumber's:
    // cucumber-js#3029).
    expect(order).toEqual(["Before", "step", "After FAILED error"]);
    expect(statusesOf(run.query)).toEqual([
      "hook: PASSED",
      "a step: PASSED",
      "it fails: FAILED",
      "a later step: SKIPPED",
      "hook: PASSED",
    ]);
    const kinds = run.query
      .envelopes()
      .map((envelope) => Object.keys(envelope)[0])
      .filter((kind) => /^test(Case|Step)(Started|Finished)$/.test(kind ?? ""));
    expect(kinds).toEqual([
      "testCaseStarted",
      ...Array.from({ length: 5 }, () => [
        "testStepStarted",
        "testStepFinished",
      ]).flat(),
      "testCaseFinished",
    ]);
    expect(run.success).toBe(false);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(valuesOf(failed?.failures)).toEqual([failure]);
    expect(failed?.result.exception).toMatchObject({
      type: "Error",
      message: "it failed",
    });
    // The failures are the query's record's, never on the message: cucumber's, as JSON has it.
    const message = run.query
      .envelopes()
      .find(
        ({ testStepFinished }) =>
          testStepFinished?.testStepResult.status === "FAILED",
      );
    expect(message).toEqual(JSON.parse(JSON.stringify(message)));
    expect(
      Object.getOwnPropertySymbols(message?.testStepFinished?.testStepResult),
    ).toEqual([]);
    expect(
      run.query.results().filter(({ failures }) => failures.length > 0),
    ).toEqual([failed]);
  });

  test("a thrown value that isn't an error: the step fails with its text (cucumber's `util.format`), the value its failure", async () => {
    const noPrototype = Object.assign(Object.create(null) as object, {
      code: 1,
    });
    const runner = runnerOf([
      call("Given", "a step", () => undefined),
      call("When", "it fails", () => {
        throw noPrototype;
      }),
      call("Then", "a later step", () => undefined),
    ]);
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(statusesOf(run.query)).toEqual([
      "a step: PASSED",
      "it fails: FAILED",
      "a later step: SKIPPED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.result.message).toBe("Error: { code: 1 }");
    expect(valuesOf(failed?.failures)).toEqual([noPrototype]);
  });

  test("cucumber's `result` is the recorded one, frozen: a hook that writes to it fails, what ran stays as it ended", async () => {
    const passing = gherkinOf(`Feature: A
  Scenario: s
    Given a step
`);
    for (const kind of ["AfterStep", "After"]) {
      const runner = runnerOf([
        call(kind, ({ result }: { result: TestStepResult }) => {
          expect(Object.isFrozen(result.duration)).toBe(true);
          result.status = TestStepResultStatus.SKIPPED;
        }),
        call("Given", "a step", () => undefined),
      ]);
      const run = await runner.runScenario({ ...scenario(passing) });
      expect(run.success).toBe(false);
      expect(
        run.query.results().flatMap(({ failures }) => valuesOf(failures)),
      ).toEqual([
        new TypeError(
          "Cannot assign to read only property 'status' of object '#<Object>'",
        ),
      ]);
    }
  });

  test("the plugin's `result` is each hook's own: writing to it changes nothing of the run's, its errors never frozen", async () => {
    const error = new Error("no");
    const seen: unknown[] = [];
    const write = ({ result }: { result: InvocationResult }) => {
      seen.push(result.status, ...result.errors);
      result.status = TestStepResultStatus.PASSED;
      result.errors.length = 0;
    };
    const runner = runnerOf([
      lotun("After", write),
      lotun("After", write),
      lotun("Given", "a step", () => undefined),
      lotun("When", "it fails", () => {
        throw error;
      }),
      lotun("Then", "a later step", () => undefined),
    ]);
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(run.success).toBe(false);
    expect(seen).toEqual(["FAILED", error, "FAILED", error]);
    expect(Object.isFrozen(error)).toBe(false);
  });
});

test("undefined, ambiguous and pending steps; `strict: false` passes a pending one", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: undefined
    Given nobody defined this
  Scenario: ambiguous
    Given twice
  Scenario: pending
    Given later
`);
  const calls = [
    call("Given", "twice", () => undefined),
    call("Given", /^twi/, () => undefined),
    call("Given", "later", () => "pending"),
  ];
  const runner = runnerOf(calls);
  const undefinedRun = await runner.runScenario({ ...scenario(feature, 0) });
  expect(statusesOf(undefinedRun.query)).toEqual([
    "nobody defined this: UNDEFINED",
  ]);
  expect(undefinedRun.success).toBe(false);
  expect(
    statusesOf((await runner.runScenario({ ...scenario(feature, 1) })).query),
  ).toEqual(["twice: AMBIGUOUS"]);
  expect((await runner.runScenario({ ...scenario(feature, 2) })).success).toBe(
    false,
  );
  expect(
    (
      await runnerOf(calls, { strict: false }).runScenario({
        ...scenario(feature, 2),
      })
    ).success,
  ).toBe(true);
});

test("an option given as `undefined` is its default", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given later
`);
  let parameters: unknown;
  const run = await runnerOf(
    [
      call("Given", "later", function (this: { parameters: unknown }) {
        ({ parameters } = this);
        return "pending";
      }),
    ],
    { strict: undefined, dryRun: undefined, worldParameters: undefined },
  ).runScenario({ ...scenario(feature) });
  expect(statusesOf(run.query)).toEqual(["later: PENDING"]);
  expect(run.success).toBe(false);
  expect(parameters).toEqual({});
});

test("a dry run: hooks and defined steps skipped, undefined ones still undefined, never failing", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    Then nobody defined this
`);
  const runner = runnerOf(
    [call("Before", () => undefined), call("Given", "a step", () => undefined)],
    { dryRun: true },
  );
  const run = await runner.runScenario({ ...scenario(feature) });
  expect(statusesOf(run.query)).toEqual([
    "hook: SKIPPED",
    "a step: SKIPPED",
    "nobody defined this: UNDEFINED",
  ]);
  expect(run.success).toBe(true);
});

test("arguments: parameter types (their transformer's `this` the World), a data table, a doc string", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a red ball and:
      | a | b |
      | 1 | 2 |
    Then the text:
      """
      hello
      """
`);
  const seen: unknown[] = [];
  class TestWorld {
    readonly prefix = "#";
  }
  // The host's scope: what its `world` reads while a step runs.
  const scope = variableScope();
  const runner = runnerOf(
    [
      lotun("makeWorld", () => new TestWorld()),
      call("defineParameterType", {
        name: "color",
        regexp: /red|blue/,
        transformer(this: TestWorld, value: string) {
          return `${this.prefix}${value}`;
        },
      }),
      call(
        "Given",
        "a {color} ball and:",
        (color: string, table: { hashes(): unknown }) =>
          void seen.push(color, table.hashes()),
      ),
      call("Then", "the text:", function (this: unknown, text: string) {
        seen.push(
          text,
          this instanceof TestWorld,
          scope.world() === this ? "world" : "no world",
        );
      }),
    ],
    {},
    { scope },
  );
  expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
    true,
  );
  expect(seen).toEqual(["#red", [{ a: "1", b: "2" }], "hello", true, "world"]);
});

test.for([{ thrown: undefined }, { thrown: null }])(
  "a parameter type's transformer throwing $thrown: the step fails with its text, its code not run",
  async ({ thrown }) => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a red ball
`);
    let ran = false;
    const runner = runnerOf([
      call("defineParameterType", {
        name: "color",
        regexp: /red|blue/,
        transformer() {
          throw thrown;
        },
      }),
      call("Given", "a {color} ball", () => {
        ran = true;
      }),
    ]);
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(statusesOf(run.query)).toEqual(["a red ball: FAILED"]);
    expect(run.success).toBe(false);
    expect(ran).toBe(false);
    const [failed] = run.query.results();
    expect(failed?.result.message).toBe(`Error: ${String(thrown)}`);
    expect(valuesOf(failed?.failures)).toEqual([thrown]);
  },
);

test("the World's attach/log/link: attachments of the running step", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given it attaches
`);
  const runner = runnerOf(
    [
      call(
        "Given",
        "it attaches",
        function (this: {
          log(text: string): void;
          attach(data: string, type: string): void;
        }) {
          this.log("hello");
          this.attach("e30=", "base64:application/json");
        },
      ),
    ],
    {},
    {},
  );
  const run = await runner.runScenario({ ...scenario(feature) });
  const [log, json] = run.query.attachments();
  const testStepId = run.query.results()[0]?.testStepId;
  expect(log).toMatchObject({
    body: "hello",
    mediaType: "text/x.cucumber.log+plain",
    testStepId,
  });
  expect(json).toMatchObject({
    body: "e30=",
    contentEncoding: "BASE64",
    mediaType: "application/json",
  });
});

test("the runtime's `attach` with no step or hook running: cucumber's error, nothing recorded", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  let attachLater: (() => void) | undefined;
  const runner = runnerOf([
    call("Given", "a step", function (this: { log(text: string): void }) {
      attachLater = () => {
        this.log("late");
      };
    }),
  ]);
  const notRunning =
    "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.";
  expect(() =>
    runner.attach({
      body: "x",
      mediaType: "text/plain",
      contentEncoding: AttachmentContentEncoding.IDENTITY,
    }),
  ).toThrow(notRunning);
  const run = await runner.runScenario({ ...scenario(feature) });
  expect(run.success).toBe(true);
  // After its test case: no step running.
  expect(attachLater).toThrow(notRunning);
  expect(run.query.attachments()).toEqual([]);
});

test("a World's `log` called late, by a step its scenario stopped waiting for: cucumber's error, nothing on the scenario running by then", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step left running
  Scenario: two
    Given a step
`);
  let logLate: (() => void) | undefined;
  let thrown: unknown;
  const runner = newRuntime({
    conventions: presetConventions(),
    // Cucumber's World, made by the runtime.
    settings: createPreset("@cucumber/cucumber").settings,
    newId: IdGenerator.incrementing(),
    calls: [
      call(
        "Given",
        "a step left running",
        { timeout: 10 },
        function (this: World) {
          logLate = () => {
            this.log("late");
          };
          return new Promise(() => undefined);
        },
      ),
      call("Given", "a step", function (this: World) {
        try {
          logLate?.();
        } catch (error) {
          thrown = error;
        }
        this.log("its own");
      }),
    ],
  });
  const one = await runner.runScenario({ ...scenario(feature) });
  const two = await runner.runScenario({ ...scenario(feature, 1) });
  expect(one.success).toBe(false);
  expect(one.query.attachments()).toEqual([]);
  expect(two.success).toBe(true);
  expect(two.query.attachments().map(({ body }) => body)).toEqual(["its own"]);
  expect(thrown).toMatchObject({
    message:
      "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.",
  });
});

test("the runtime's `attach` in a scenario with no step or hook running (as its World is made): cucumber's error, the World's failure", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  let steps = 0;
  const runner: Runtime = runnerOf([
    lotun("makeWorld", () => {
      runner.attach({
        body: "early",
        mediaType: "text/plain",
        contentEncoding: AttachmentContentEncoding.IDENTITY,
      });
    }),
    call("Given", "a step", () => {
      steps += 1;
    }),
  ]);
  const run = await runner.runScenario({ ...scenario(feature) });
  expect(run.success).toBe(false);
  expect(valuesOf(run.query.testRunFailures())).toEqual([
    expect.objectContaining({
      message:
        "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.",
    }),
  ]);
  expect(steps).toBe(0);
  expect(run.query.attachments()).toEqual([]);
});

describe("user code", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  // Vitest's fake clock, the runtime's timers too (the globals as it's made): a timeout and the
  // code it limits are timers of one clock, not a race of real ones, which a pause of the process
  // between the two decides (Windows CI).
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  /** `running`'s value, the fake clock run until no timer is left. */
  const settled = <T>(running: Promise<T>) =>
    Promise.all([running, vi.runAllTimersAsync()]).then(([value]) => value);
  const resultOf = async (calls: SupportCall[]) =>
    (
      await settled(runnerOf(calls).runScenario({ ...scenario(feature) }))
    ).query.results()[0]?.result;

  test("a callback, its error; both a callback and a promise: cucumber's error", async () => {
    expect(
      (
        await resultOf([
          call(
            "Given",
            "a step",
            (done: (error?: unknown) => void) => void setTimeout(done, 1),
          ),
        ])
      )?.status,
    ).toBe("PASSED");
    expect(
      (
        await resultOf([
          call(
            "Given",
            "a step",
            (done: (error?: unknown) => void) =>
              void done(new Error("callback error")),
          ),
        ])
      )?.message,
    ).toContain("callback error");
    expect(
      (
        await resultOf([
          call("Given", "a step", async (done: () => void) => void done),
        ])
      )?.message,
    ).toContain(
      "function uses multiple asynchronous interfaces: callback and promise",
    );
  });

  /**
   * A host's default timeouts of `milliseconds`: the plugin's preset's settings with them (what the
   * run starts with).
   */
  const defaultTimeoutsOf = (milliseconds: number): Setup => ({
    settings: {
      ...pluginSettings(),
      timeouts: {
        hook: milliseconds,
        globalHook: milliseconds,
        step: milliseconds,
      },
    },
  });
  /** The settings' default timeouts, 5 ms. */
  const fast = defaultTimeoutsOf(5);

  test("the settings' default timeout, unless a definition has its own", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 50));
    const resultWith = async (calls: SupportCall[]) =>
      (
        await settled(
          runnerOf(calls, {}, {}, fast).runScenario({ ...scenario(feature) }),
        )
      ).query.results()[0]?.result;
    expect(
      (await resultWith([call("Given", "a step", slow)]))?.message,
    ).toContain("Step timed out in 5ms");
    expect(
      (await resultWith([call("Given", "a step", { timeout: 1000 }, slow)]))
        ?.status,
    ).toBe("PASSED");
  });

  test("a definition's own timeout: a hook's in `\"@lotun/vitest-cucumber\"` instead of the default, `0` none; cucumber's `0` at once (1 ms), `-1` none, `null` the default", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 20));
    // A default timeout the code outlasts (`fast`): only "none" passes.
    const resultWith = async (calls: SupportCall[]) =>
      (
        await settled(
          runnerOf(calls, {}, {}, fast).runScenario({ ...scenario(feature) }),
        )
      ).query.results()[0]?.result;
    // A hook's: the Before hook's result, then the step's with its BeforeStep hook.
    const step = lotun("Given", "a step", () => undefined);
    for (const method of ["Before", "BeforeStep"]) {
      for (const timeout of [1000, 0]) {
        expect(
          (await resultWith([lotun(method, { timeout }, slow), step]))?.status,
        ).toBe("PASSED");
      }
      expect(
        (await resultWith([lotun(method, { timeout: 2 }, slow), step]))
          ?.message,
      ).toContain("timed out in 2ms");
    }
    expect(
      (await resultWith([lotun("Given", "a step", { timeout: 1000 }, slow)]))
        ?.status,
    ).toBe("PASSED");
    expect(
      (await resultWith([call("Given", "a step", { timeout: 0 }, slow)]))
        ?.message,
    ).toContain("Step timed out in 1ms");
    expect(
      (await resultWith([call("Given", "a step", { timeout: null }, slow)]))
        ?.message,
    ).toContain("Step timed out in 5ms");
    expect(
      (await resultWith([call("Given", "a step", { timeout: -1 }, slow)]))
        ?.status,
    ).toBe("PASSED");
  });

  test("a definition without its own timeout: none by default (the plugin's preset's settings), the settings' default timeout in both conventions (a run hook's and the context's maker's too), `0` none", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 20));
    /** Whether a slow BeforeAll hook, then a slow step, pass with `setup`, in each convention. */
    const passing = async (setup?: Setup) => {
      const passed: boolean[] = [];
      for (const made of [lotun, call]) {
        const runtime = runnerOf(
          [made("BeforeAll", slow), made("Given", "a step", slow)],
          {},
          {},
          setup,
        );
        passed.push(
          (await settled(runtime.beforeAll())).success,
          (
            await settled(runtime.runScenario({ ...scenario(feature) }))
          ).query.results()[0]?.result.status === "PASSED",
        );
      }
      return passed;
    };
    expect(await passing()).toEqual([true, true, true, true]);
    expect(await passing(fast)).toEqual([false, false, false, false]);
    expect(await passing(defaultTimeoutsOf(0))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    // The context's maker: a run hook's limit.
    const context = runnerOf(
      [lotun("makeContext", slow), lotun("Given", "a step", () => undefined)],
      {},
      {},
      fast,
    );
    expect((await settled(context.beforeAll())).success).toBe(false);
  });

  test("a `setDefaultTimeout` call: its default over the settings', for both conventions' definitions (a run hook's too), the last call's", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 20));
    /** Whether a slow BeforeAll hook, then a slow step, pass after `settings`, in each convention. */
    const passing = async (settings: SupportCall[], setup?: Setup) => {
      const passed: boolean[] = [];
      for (const made of [lotun, call]) {
        const runtime = runnerOf(
          [...settings, made("BeforeAll", slow), made("Given", "a step", slow)],
          {},
          {},
          setup,
        );
        passed.push(
          (await settled(runtime.beforeAll())).success,
          (
            await settled(runtime.runScenario({ ...scenario(feature) }))
          ).query.results()[0]?.result.status === "PASSED",
        );
      }
      return passed;
    };
    expect(await passing([call("setDefaultTimeout", 5)])).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(await passing([call("setDefaultTimeout", 1000)], fast)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(
      await passing(
        [call("setDefaultTimeout", 5), call("setDefaultTimeout", -1)],
        fast,
      ),
    ).toEqual([true, true, true, true]);
  });

  test("its own timeout, and cucumber's wrong arity error", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      (await resultOf([call("Given", "a step", { timeout: 5 }, slow)]))
        ?.message,
    ).toContain("Step timed out in 5ms");
    expect(
      (
        await resultOf([
          call("Given", "a step", (a: unknown, b: unknown) => void [a, b]),
        ])
      )?.message,
    ).toBe(
      "Error: function has 2 arguments, should have 0 (if synchronous or returning a promise) or 1 (if accepting a callback)",
    );
  });
});

/** What ends the scenario of a plugin's step or hook. */
interface UserScenario {
  scenario: Pick<InvocationScenario, "skip" | "pending">;
}

/** A plugin's step, or step hook, code's `step`. */
interface UserStep {
  pickle: PickleStep;
  dataTable: DataTable | undefined;
  docString: DocString | undefined;
}

describe("a step's data table and doc string: its convention's `stepData`", () => {
  const feature = gherkinOf(
    'Feature: A\n  Scenario: one\n    Given cucumber\'s\n      | a |\n    Given the doc string\n      """\n      text\n      """\n    Given the plugin\'s\n      | b |\n',
  );
  const runnerWith = (got: unknown[], setup?: Setup) =>
    runnerOf(
      [
        call("Given", "cucumber's", (table: unknown) => void got.push(table)),
        call("Given", "the doc string", (text: unknown) => void got.push(text)),
        lotun(
          "Given",
          "the plugin's",
          ({ step }: { step: UserStep }) => void got.push(step.dataTable),
        ),
      ],
      {},
      {},
      setup,
    );

  test("the presets' conventions: a table the runtime's `DataTable`, cucumber's doc string its text", async () => {
    const got: unknown[] = [];
    const { query } = await runnerWith(got).runScenario({
      ...scenario(feature),
    });
    expect(statusesOf(query)).toEqual([
      "cucumber's: PASSED",
      "the doc string: PASSED",
      "the plugin's: PASSED",
    ]);
    expect(got[0]).toBeInstanceOf(DataTable);
    expect((got[0] as DataTable).raw()).toEqual([["a"]]);
    expect(got[1]).toBe("text");
    expect(got[2]).toBeInstanceOf(DataTable);
    expect((got[2] as DataTable).raw()).toEqual([["b"]]);
  });

  test("a host's `stepData` for cucumber's convention (the plugin's: the installed cucumber's `DataTable`): its steps alone", async () => {
    class HostTable {
      readonly table: unknown;
      constructor(table: unknown) {
        this.table = table;
      }
    }
    const got: unknown[] = [];
    const { query } = await runnerWith(got, {
      conventions: conventionsWith("@cucumber/cucumber", (own) => ({
        ...own,
        stepData: (stepArguments) =>
          stepArguments.map((argument) =>
            "rows" in argument ? new HostTable(argument) : argument.content,
          ),
      })),
    }).runScenario({ ...scenario(feature) });
    expect(statusesOf(query)).toEqual([
      "cucumber's: PASSED",
      "the doc string: PASSED",
      "the plugin's: PASSED",
    ]);
    expect(got[0]).toBeInstanceOf(HostTable);
    expect((got[0] as HostTable).table).toMatchObject({
      rows: [{ cells: [{ value: "a" }] }],
    });
    expect(got[1]).toBe("text");
    // The plugin's convention keeps the runtime's.
    expect(got[2]).toBeInstanceOf(DataTable);
  });
});

describe("what the user's code gets of the pickle and the document: the host's own, frozen", () => {
  /** What a hook gets of them, by either convention: cucumber's hook parameter, or the plugin's object. */
  type Given =
    | {
        pickle: Pickle;
        gherkinDocument: GherkinDocument;
        pickleStep?: PickleStep;
      }
    | { scenario: InvocationScenario; step?: UserStep };
  const dataOf = (given: Given) =>
    "scenario" in given
      ? { ...given.scenario, pickleStep: given.step?.pickle }
      : given;
  const firstStep = ({ steps: [step] }: Pickle) => step as PickleStep;
  const tagged = `@smoke
Feature: A
  Scenario: s
    Given a step
      | a |
`;

  test.each([
    ["cucumber's", call],
    ["the plugin's", lotun],
  ])(
    "by %s convention: the same objects in every hook and attempt",
    async (_name, define) => {
      const feature = gherkinOf(tagged);
      const before = structuredClone(feature);
      const [pickle] = feature.pickles;
      const kinds: string[] = [];
      const note = (kind: string) => (given: Given) => {
        kinds.push(kind);
        const data = dataOf(given);
        expect(data.pickle).toBe(pickle);
        expect(data.gherkinDocument).toBe(feature.document);
        if (kind.endsWith("Step")) {
          expect(data.pickleStep).toBe(pickle?.steps[0]);
        }
      };
      const runner = runnerOf([
        define("Before", note("Before")),
        define("BeforeStep", note("BeforeStep")),
        define("AfterStep", note("AfterStep")),
        define("After", note("After")),
        define("Given", "a step", (table: unknown) => void table),
      ]);
      for (let count = 1; count <= 2; count += 1) {
        const run = await runner.runScenario({ ...scenario(feature) });
        expect(run.success).toBe(true);
      }
      const attempt = ["Before", "BeforeStep", "AfterStep", "After"];
      expect(kinds).toEqual([...attempt, ...attempt]);
      expect(feature).toEqual(before);
    },
  );

  test.each<[string, (data: InvocationScenario) => void]>([
    ["the pickle's tags", ({ pickle }) => void (pickle.tags = [])],
    ["a step's text", ({ pickle }) => void (firstStep(pickle).text = "x")],
    [
      "a step's data table",
      ({ pickle }) =>
        void (firstStep(pickle).argument?.dataTable?.rows as unknown[]).push({
          cells: [],
        }),
    ],
    [
      "the document's tags",
      ({ gherkinDocument }) =>
        void (gherkinDocument.feature?.tags as unknown[]).pop(),
    ],
  ])(
    "writing to %s: the hook's `TypeError`, a retry's too",
    async (_what, write) => {
      const feature = gherkinOf(tagged);
      const before = structuredClone(feature);
      const runner = runnerOf([
        lotun("Before", (given: { scenario: InvocationScenario }) => {
          write(given.scenario);
        }),
        lotun("Given", "a step", () => undefined),
      ]);
      for (let count = 1; count <= 2; count += 1) {
        const run = await runner.runScenario({ ...scenario(feature) });
        expect(run.success).toBe(false);
        expect(
          run.query.results().flatMap(({ failures }) => valuesOf(failures)),
        ).toEqual([expect.any(TypeError)]);
      }
      expect(feature).toEqual(before);
    },
  );

  test("a step's `DataTable` is its call's own: writing to it changes no other call's", async () => {
    const seen: string[][][] = [];
    const runner = runnerOf([
      lotun("Given", "a step", ({ step }: { step: UserStep }) => {
        const rows = step.dataTable?.raw() ?? [];
        seen.push(structuredClone(rows));
        rows[0]?.push("mine");
      }),
    ]);
    const feature = gherkinOf(tagged);
    for (let count = 1; count <= 2; count += 1) {
      const run = await runner.runScenario({ ...scenario(feature) });
      expect(run.success).toBe(true);
    }
    expect(seen).toEqual([[["a"]], [["a"]]]);
  });

  test("a convention's `arguments` and `stepData`: the frozen pickle's", async () => {
    const feature = gherkinOf(tagged);
    const table = feature.pickles[0]?.steps[0]?.argument?.dataTable;
    const given: unknown[] = [];
    const runner = runnerOf(
      [lotun("Given", "a step", () => undefined)],
      {},
      {},
      {
        conventions: conventionsWith("@lotun/vitest-cucumber", (own) => ({
          ...own,
          stepData: (written) => {
            given.push(...written);
            return [];
          },
          call: (code, invocation, world, signal) => {
            given.push(...(invocation.step?.arguments ?? []));
            return own.call(code, invocation, world, signal);
          },
        })),
      },
    );
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(run.success).toBe(true);
    expect(given.length).toBe(2);
    expect(given[0]).toBe(table);
    expect(given[1]).toBe(table);
    expect(Object.isFrozen(table?.rows[0]?.cells[0])).toBe(true);
  });
});

describe('a call\'s `convention: "@lotun/vitest-cucumber"`', () => {
  type Cart = { parameters: unknown; items?: unknown[] };
  const oneStep = (step: string) =>
    gherkinOf(`Feature: A\n  Scenario: one\n    Given ${step}\n`);

  test("a step: one object first, `world`, `scenario` and `step`, its `dataTable` and `docString` each `undefined` without one, then the expression's arguments; no `this`", async () => {
    const seen: unknown[] = [];
    const worlds: unknown[] = [];
    const code = function (
      this: unknown,
      {
        world,
        step: { dataTable, docString },
      }: { world: Cart; step: UserStep },
      count: number,
    ) {
      worlds.push(this, world);
      seen.push([
        world.parameters,
        count,
        dataTable?.raw(),
        docString && [docString.content, docString.mediaType],
      ]);
    };
    for (const feature of [
      oneStep("2 items\n      | a |"),
      oneStep('2 items\n      """\n      text\n      """'),
      oneStep('2 items\n      | a |\n      """json\n      text\n      """'),
      oneStep("2 items"),
    ]) {
      const runner = runnerOf(
        [
          call("Before", function (this: Cart) {
            worlds.push(this);
          }),
          lotun("Given", "{int} items", code),
        ],
        { worldParameters: { currency: "EUR" } },
        {},
      );
      const { query } = await runner.runScenario({ ...scenario(feature) });
      expect(statusesOf(query)).toEqual(["hook: PASSED", "2 items: PASSED"]);
    }
    expect(seen).toEqual([
      [{ currency: "EUR" }, 2, [["a"]], undefined],
      [{ currency: "EUR" }, 2, undefined, ["text", undefined]],
      [{ currency: "EUR" }, 2, [["a"]], ["text", "json"]],
      [{ currency: "EUR" }, 2, undefined, undefined],
    ]);
    // Per scenario: the Before hook's `this` (cucumber's), the step's (none) and its first
    // argument, the same World.
    expect(worlds[1]).toBeUndefined();
    expect(worlds[2]).toBe(worlds[0]);
  });

  test("the first object's keys, and its step's: the same whatever data the step has, in whatever order", async () => {
    const keys: string[][] = [];
    const runner = runnerOf([
      lotun("Given", "a step", (own: { step: UserStep }) => {
        keys.push([...Object.keys(own), ...Object.keys(own.step)]);
      }),
    ]);
    for (const argument of [
      '\n      """\n      text\n      """\n      | a |',
      '\n      | a |\n      """\n      text\n      """',
      "",
    ]) {
      await runner.runScenario({ ...scenario(oneStep(`a step${argument}`)) });
    }
    const all = ["world", "scenario", "step", "signal"];
    const ofStep = ["pickle", "dataTable", "docString"];
    const each = [...all, ...ofStep];
    expect(keys).toEqual([each, each, each]);
  });

  test("no arity check: fewer parameters, or more (`undefined`), both run", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun(
        "Given",
        "{int} items",
        ({ world }: { world: Cart }) => void seen.push(world),
      ),
      lotun(
        "When",
        "{int} more",
        (_: unknown, count: number, extra: unknown) =>
          void seen.push(count, extra),
      ),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    });
    expect(statusesOf(query)).toEqual(["2 items: PASSED", "3 more: PASSED"]);
    expect(seen.slice(1)).toEqual([3, undefined]);
  });

  test("no callback form: a parameter more than it's given isn't cucumber's callback, a promise is awaited", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      // Cucumber would take `done` for its callback and wait for it.
      lotun(
        "Given",
        "{int} items",
        (_: unknown, _count: number, done: unknown) =>
          void seen.push(typeof done),
      ),
      lotun("When", "{int} more", async (_: { world: Cart }, count: number) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        seen.push(count);
      }),
      lotun(
        "Before",
        (_: unknown, done: unknown) => void seen.push(typeof done),
      ),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    });
    expect(statusesOf(query)).toEqual([
      "hook: PASSED",
      "2 items: PASSED",
      "3 more: PASSED",
    ]);
    expect(seen).toEqual(["undefined", "undefined", 3]);
  });

  test("a hook: one object, `world` and its scenario, a step hook's step", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("makeWorld", (): Cart => ({ parameters: undefined })),
      lotun(
        "Before",
        ({ world }: { world: Cart }) => void seen.push(["Before", world.items]),
      ),
      lotun(
        "Before",
        { tags: "@none" },
        ({ world }: { world: Cart }) => void seen.push(world),
      ),
      lotun(
        "After",
        ({
          world,
          scenario: own,
        }: {
          world: Cart;
          scenario: { pickle: Pickle };
        }) => void seen.push(["After", world.items, own.pickle.name]),
      ),
      lotun(
        "BeforeStep",
        ({ world, step }: { world: Cart; step: UserStep }) =>
          void seen.push(["BeforeStep", world.items, step.pickle.text]),
      ),
      lotun(
        "AfterStep",
        ({ world, result }: { world: Cart; result: { status: string } }) =>
          void seen.push(["AfterStep", world.items, result.status]),
      ),
      lotun(
        "Given",
        "{int} items",
        ({ world }: { world: Cart }, count: number) => {
          world.items = [count];
        },
      ),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(oneStep("2 items")),
    });
    expect(statusesOf(query)).toEqual([
      "hook: PASSED",
      "2 items: PASSED",
      "hook: PASSED",
    ]);
    expect(seen).toEqual([
      ["Before", undefined],
      ["BeforeStep", undefined, "2 items"],
      ["AfterStep", [2], "PASSED"],
      ["After", [2], "one"],
    ]);
  });

  test("a definition function wrapper gets the World as `this` and a cucumber step's arguments", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        call(
          "setDefinitionFunctionWrapper",
          (code: Code) =>
            function (this: Cart, ...args: unknown[]) {
              seen.push(["wrapper", this.parameters, args]);
              return code.apply(this, args);
            },
        ),
        call("Given", "{int} items", function (this: Cart, count: number) {
          seen.push(["step", count]);
        }),
      ],
      {},
      {},
    );
    const { query } = await runner.runScenario({
      ...scenario(oneStep("2 items")),
    });
    expect(statusesOf(query)).toEqual(["2 items: PASSED"]);
    expect(seen).toEqual([
      // Cucumber's callback last, as cucumber passes it (the code's length decides if it's used).
      ["wrapper", {}, [2, expect.any(Function)]],
      ["step", 2],
    ]);
  });

  test("a test run hook: one object, `context` (the run's), no `this`, no callback", async () => {
    const seen: unknown[] = [];
    type Context = { parameters: unknown; db: string };
    const runner = runnerOf(
      [
        lotun("makeContext", ({ parameters }: { parameters: unknown }) => ({
          parameters,
          db: "down",
        })),
        lotun(
          "BeforeAll",
          function (this: unknown, { context }: { context: Context }) {
            seen.push(["BeforeAll", context.db, this]);
            context.db = "up";
          },
        ),
        lotun(
          "AfterAll",
          ({ context }: { context: Context }, done: unknown) => {
            seen.push(["AfterAll", context.db, typeof done]);
          },
        ),
        // Cucumber's own: one argument is its callback.
        call("AfterAll", (done: () => void) => {
          seen.push(["AfterAll, cucumber's", typeof done]);
          done();
        }),
      ],
      { worldParameters: { currency: "EUR" } },
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.afterAll()).success).toBe(true);
    expect(seen).toEqual([
      ["BeforeAll", "down", undefined],
      ["AfterAll, cucumber's", "function"],
      // The same context: what BeforeAll kept on it.
      ["AfterAll", "up", "undefined"],
    ]);
  });

  test("a test run hook without a `makeContext` call: `undefined`", async () => {
    const seen: unknown[] = [];
    const calls = [
      lotun(
        "BeforeAll",
        ({ context }: { context: unknown }) => void seen.push(context),
      ),
      lotun(
        "AfterAll",
        ({ context }: { context: unknown }) => void seen.push(context),
      ),
    ];
    const runtime = createRuntime({
      calls,
      options: { worldParameters: { url: "x" } },
    });
    expect((await runtime.beforeAll()).success).toBe(true);
    expect((await runtime.afterAll()).success).toBe(true);
    expect(seen).toEqual([undefined, undefined]);
  });

  test("a parameter type's transformer: the World first, no `this`, then the match's groups (cucumber's: `this` alone)", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("makeWorld", () => ({ prefix: "#" })),
      lotun("defineParameterType", {
        name: "tagged",
        regexp: /#(\w+)/,
        transformer: function (
          this: unknown,
          { world }: { world: { prefix: string } },
          name: string,
        ) {
          seen.push(this);
          return `${world.prefix}${name}`;
        },
      }),
      call("defineParameterType", {
        name: "plain",
        regexp: /!(\w+)/,
        transformer: function (this: { prefix: string }, name: string) {
          return `${this.prefix}${name}`;
        },
      }),
      lotun(
        "Given",
        "{tagged} and {plain}",
        (_: { world: unknown }, tagged: string, plain: string) =>
          void seen.push(tagged, plain),
      ),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(oneStep("#a and !b")),
    });
    expect(statusesOf(query)).toEqual(["#a and !b: PASSED"]);
    expect(seen).toEqual([undefined, "#a", "#b"]);
  });

  test("the call's convention decides, not the code: a `world` parameter with cucumber's is its first argument; a `function` with `@lotun/vitest-cucumber` gets the World first and no `this`", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      // Cucumber's convention (the default): its first parameter is the step's argument, its name
      // nothing.
      call("Given", "{int} items", (world: unknown) => void seen.push(world)),
      lotun(
        "When",
        "{int} more",
        function (this: unknown, { world }: { world: Cart }, count: number) {
          seen.push(this, typeof world, count);
        },
      ),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    });
    expect(statusesOf(query)).toEqual(["2 items: PASSED", "3 more: PASSED"]);
    expect(seen).toEqual([2, undefined, "object", 3]);
  });
});

describe("the run's context (a `makeContext` call's function: the plugin's `defineSupport`)", () => {
  const feature = gherkinOf("Feature: A\n  Scenario: one\n    Given a step\n");

  test("one a run: after `afterAll`, `beforeAll` or a scenario starts another, its context made anew on the world parameters as given", async () => {
    const seen: string[] = [];
    interface Context {
      id: number;
      open: boolean;
      parameters: { used?: number };
    }
    const saw =
      (name: string) =>
      ({ id, open, parameters }: Context) => {
        seen.push(
          `${name} ${String(id)} ${open ? "open" : "closed"}, used ${String(parameters.used)}`,
        );
      };
    let made = 0;
    const runner = runnerOf(
      [
        lotun(
          "makeContext",
          ({ parameters }: { parameters: { used?: number } }): Context => {
            parameters.used = (parameters.used ?? 0) + 1;
            made += 1;
            return { id: made, open: true, parameters };
          },
        ),
        lotun("makeWorld", ({ context }: { context: Context }) => context),
        lotun("BeforeAll", ({ context }: { context: Context }) => {
          saw("BeforeAll")(context);
        }),
        lotun("AfterAll", async ({ context }: { context: Context }) => {
          context.open = false;
          await Promise.resolve();
          saw("AfterAll")(context);
        }),
        lotun("Given", "a step", ({ world }: { world: Context }) => {
          saw("step")(world);
        }),
      ],
      { worldParameters: {} },
    );
    const runs = [
      await runner.beforeAll(),
      await runner.runScenario({ ...scenario(feature) }),
      await runner.afterAll(),
      await runner.beforeAll(),
      await runner.runScenario({ ...scenario(feature) }),
    ];
    // The third starts as the second is still being closed.
    runs.push(
      ...(await Promise.all([
        runner.afterAll(),
        runner.runScenario({ ...scenario(feature) }),
      ])),
    );
    expect(runs.map(({ success }) => success)).toEqual(runs.map(() => true));
    expect(seen.slice(0, 5)).toEqual([
      "BeforeAll 1 open, used 1",
      "step 1 open, used 1",
      "AfterAll 1 closed, used 1",
      "BeforeAll 2 open, used 1",
      "step 2 open, used 1",
    ]);
    expect(seen.slice(5).sort()).toEqual([
      "AfterAll 2 closed, used 1",
      "step 3 open, used 1",
    ]);
  });

  test("`beforeAll` or `afterAll` called again in the same run: the host's error, no hook run", async () => {
    const ran: string[] = [];
    const runner = runnerOf([
      call("BeforeAll", () => void ran.push("BeforeAll")),
      call("AfterAll", () => void ran.push("AfterAll")),
    ]);
    const nothingToEnd =
      "afterAll() has no run to end: it was already called, or nothing ran before it";
    await expect(runner.afterAll()).rejects.toThrow(nothingToEnd);
    await runner.beforeAll();
    await expect(runner.beforeAll()).rejects.toMatchObject({
      kind: "internal",
      message:
        "beforeAll() was already called: call afterAll() before you call it again",
    });
    await runner.afterAll();
    await expect(runner.afterAll()).rejects.toMatchObject({
      kind: "internal",
      message: nothingToEnd,
    });
    expect(ran).toEqual(["BeforeAll", "AfterAll"]);
  });

  test("a `filter` that throws: the promise rejects with its error, the run neither begun nor ended", async () => {
    const ran: string[] = [];
    const runner = runnerOf([
      call("BeforeAll", () => void ran.push("BeforeAll")),
      call("AfterAll", () => void ran.push("AfterAll")),
    ]);
    const error = new Error("the host's");
    const filter = () => {
      throw error;
    };
    // The promise first: an error thrown at the call would fail the test here.
    const beforeAll = runner.beforeAll({ filter });
    await expect(beforeAll).rejects.toBe(error);
    await runner.beforeAll();
    const afterAll = runner.afterAll({ filter });
    await expect(afterAll).rejects.toBe(error);
    await runner.afterAll();
    expect(ran).toEqual(["BeforeAll", "AfterAll"]);
  });

  test("made once, as the first run starts: given a copy of the world parameters, awaited", async () => {
    const made: unknown[] = [];
    const parameters = { currency: "EUR" };
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        lotun("makeContext", async (options: { parameters: unknown }) => {
          made.push(options);
          await new Promise((resolve) => setTimeout(resolve, 1));
          return { made: made.length };
        }),
        lotun("makeWorld", ({ context }: { context: unknown }) => ({
          context,
        })),
        lotun(
          "BeforeAll",
          ({ context }: { context: unknown }) => void seen.push(context),
        ),
        lotun(
          "Given",
          "a step",
          ({ world }: { world: { context: unknown } }) => {
            seen.push(world.context);
          },
        ),
        lotun(
          "AfterAll",
          ({ context }: { context: unknown }) => void seen.push(context),
        ),
      ],
      { worldParameters: parameters },
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
    expect((await runner.afterAll()).success).toBe(true);
    // What the support extends too, by its names (here none).
    expect(made).toEqual([
      { parameters, extensions: {}, signal: expect.any(AbortSignal) },
    ]);
    expect((made[0] as { parameters: unknown }).parameters).not.toBe(
      parameters,
    );
    expect(seen).toEqual(Array(4).fill({ made: 1 }));
    expect(new Set(seen).size).toBe(1);
  });

  test("one object for both conventions' test run hooks (cucumber's `this`, cucumber's `context` while one runs) and the World's factory", async () => {
    const scope = variableScope();
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        call("BeforeAll", function (this: { db?: string }) {
          seen.push(this, scope.context());
          this.db = "up";
        }),
        lotun(
          "AfterAll",
          ({ context }: { context: { db?: string } }) =>
            void seen.push(context),
        ),
        call("AfterAll", function (this: unknown) {
          seen.push(this);
        }),
      ],
      { worldParameters: { currency: "EUR" } },
      { scope },
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.afterAll()).success).toBe(true);
    expect(seen).toEqual(
      Array(4).fill({ parameters: { currency: "EUR" }, db: "up" }),
    );
    expect(new Set(seen).size).toBe(1);
    expect(scope.context()).toBeUndefined();
  });

  test("cucumber's docs: a BeforeAll hook that updates `this.parameters` updates every later World's", async () => {
    const parameters = { url: "x" };
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        call("BeforeAll", function (this: { parameters: { token?: string } }) {
          this.parameters.token = "t";
        }),
        call("Given", "a step", function (this: { parameters: unknown }) {
          seen.push(this.parameters);
        }),
      ],
      { worldParameters: parameters },
      {},
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
    expect(seen).toEqual([
      { url: "x", token: "t" },
      { url: "x", token: "t" },
    ]);
    // Each World's own clone; the host's object untouched.
    expect(seen[0]).not.toBe(seen[1]);
    expect(parameters).toEqual({ url: "x" });
  });

  test("made for a scenario's World alone, without BeforeAll", async () => {
    const runner = runnerOf([
      lotun("makeContext", () => "the context"),
      lotun("makeWorld", ({ context }: { context: unknown }) => ({ context })),
      lotun("Given", "a step", ({ world }: { world: { context: unknown } }) => {
        expect(world.context).toBe("the context");
      }),
    ]);
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
  });

  test("one that fails: BeforeAll fails with its error, no test run hook of its builder runs, nor any scenario", async () => {
    const failure = new Error("no database");
    const ran: string[] = [];
    const runner = runnerOf([
      lotun("makeContext", () => Promise.reject(failure)),
      lotun("makeWorld", () => ({})),
      lotun("BeforeAll", () => void ran.push("BeforeAll")),
      lotun("AfterAll", () => void ran.push("AfterAll")),
      lotun("Given", "a step", () => void ran.push("step")),
    ]);
    const beforeAll = await runner.beforeAll();
    expect(beforeAll.success).toBe(false);
    expect(valuesOf(beforeAll.query.testRunFailures())).toEqual([failure]);
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(run.success).toBe(false);
    expect(valuesOf(run.query.testRunFailures())).toEqual([failure]);
    // Its failure shown once: nothing was made for AfterAll to clean up, its hook skipped.
    const afterAll = await runner.afterAll();
    expect(afterAll.success).toBe(true);
    expect(afterAll.query.results().map(({ result }) => result.status)).toEqual(
      ["SKIPPED"],
    );
    expect(ran).toEqual([]);
  });

  test("one that fails with no BeforeAll run before it: each scenario's failure, not AfterAll's", async () => {
    const failure = new Error("no database");
    const runner = runnerOf([
      lotun("makeContext", () => {
        throw failure;
      }),
      lotun("Given", "a step", () => undefined),
    ]);
    for (const run of [
      await runner.runScenario({ ...scenario(feature) }),
      await runner.runScenario({ ...scenario(feature) }),
    ]) {
      expect(run.success).toBe(false);
      expect(valuesOf(run.query.testRunFailures())).toEqual([failure]);
    }
    const afterAll = await runner.afterAll();
    expect(afterAll.success).toBe(true);
    expect(afterAll.query.testRunFailures()).toEqual([]);
  });

  test("a dry run makes neither the context nor the World: `undefined`", async () => {
    const made: string[] = [];
    const runner = runnerOf(
      [
        lotun("makeContext", () => void made.push("context")),
        lotun("makeWorld", () => void made.push("world")),
        lotun("BeforeAll", () => void made.push("BeforeAll")),
        lotun("Given", "a step", () => void made.push("step")),
      ],
      { dryRun: true },
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.runScenario({ ...scenario(feature) })).success).toBe(
      true,
    );
    expect(made).toEqual([]);
  });
});

describe("a `makeWorld` call's function (the plugin's `defineSupport`)", () => {
  const feature = gherkinOf(
    "Feature: A\n  Scenario: one\n    Given 2 items\n    Then it holds\n",
  );

  test("makes each scenario's World: given the run's context, awaited, the same for its steps and hooks", async () => {
    const options: unknown[] = [];
    const worlds: unknown[] = [];
    const runner = runnerOf(
      [
        lotun("makeContext", () => ({ db: "up" })),
        lotun("makeWorld", async ({ context }: { context: unknown }) => {
          options.push(context);
          await new Promise((resolve) => setTimeout(resolve, 1));
          return { items: [] as number[] };
        }),
        lotun(
          "Before",
          ({ world }: { world: unknown }) => void worlds.push(world),
        ),
        lotun(
          "Given",
          "{int} items",
          ({ world }: { world: { items: number[] } }, count: number) =>
            void world.items.push(count),
        ),
        // Cucumber's convention gets it as `this`.
        call("Then", "it holds", function (this: { items: number[] }) {
          worlds.push(this);
          expect(this.items).toEqual([2]);
        }),
      ],
      { worldParameters: { currency: "EUR" } },
      {},
    );
    for (let index = 0; index < 2; index++) {
      const { query } = await runner.runScenario({ ...scenario(feature) });
      expect(statusesOf(query)).toEqual([
        "hook: PASSED",
        "2 items: PASSED",
        "it holds: PASSED",
      ]);
    }
    // One context, made once.
    expect(options).toEqual([{ db: "up" }, { db: "up" }]);
    expect(options[0]).toBe(options[1]);
    expect(worlds[0]).toBe(worlds[1]);
    expect(worlds[0]).not.toBeInstanceOf(World);
    expect(worlds[2]).not.toBe(worlds[0]);
  });

  test("one that throws fails the scenario, as a World's constructor does", async () => {
    const failure = new Error("no World");
    const run = await runnerOf([
      lotun("makeWorld", () => {
        throw failure;
      }),
      lotun("Given", "{int} items", () => undefined),
    ]).runScenario({ ...scenario(feature) });
    expect(run.success).toBe(false);
    expect(valuesOf(run.query.testRunFailures())).toEqual([failure]);
  });
});

describe("a cancel (`runScenario`'s `signal`)", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When a slow step
    Then a later step
`);
  test("a step running: waited for, it's skipped as it ends, as the steps after it; its AfterStep and the After hooks run, given no error in cucumber's style, in the plugin's the cancel and what it threw", async () => {
    const order: string[] = [];
    const ended: [string, InvocationResult][] = [];
    const reason = new Error("aborted");
    const own = new Error("its own");
    const controller = new AbortController();
    const runner = runnerOf([
      call(
        "BeforeStep",
        ({ pickleStep }: { pickleStep: { text: string } }) =>
          void order.push(`BeforeStep ${pickleStep.text}`),
      ),
      call(
        "AfterStep",
        ({
          pickleStep,
          error,
        }: {
          pickleStep: { text: string };
          error?: unknown;
        }) => void order.push(`AfterStep ${pickleStep.text} ${String(error)}`),
      ),
      call("After", async ({ error }: { error?: unknown }) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push(`After ${String(error)}`);
      }),
      ...["AfterStep", "After"].map((kind) =>
        lotun(kind, ({ result }: { result: InvocationResult }) => {
          ended.push([kind, result]);
        }),
      ),
      call("Given", "a step", () => void order.push("step")),
      call("When", "a slow step", () => {
        order.push("slow step");
        setTimeout(() => {
          controller.abort(reason);
        }, 1);
        return new Promise<void>((_, reject) => {
          setTimeout(() => {
            order.push("slow step ended");
            reject(own);
          }, 20);
        });
      }),
      call("Then", "a later step", () => void order.push("never")),
    ]);
    const run = await runner.runScenario({
      ...scenario(feature),
      signal: controller.signal,
    });
    expect(order).toEqual([
      "BeforeStep a step",
      "step",
      "AfterStep a step undefined",
      "BeforeStep a slow step",
      "slow step",
      "slow step ended",
      "AfterStep a slow step undefined",
      "After undefined",
    ]);
    const stopped = {
      status: "SKIPPED",
      errors: [new Error("scenario cancelled", { cause: reason }), own],
    };
    expect(ended).toEqual([
      ["AfterStep", { status: "PASSED", errors: [] }],
      ["AfterStep", stopped],
      ["After", stopped],
    ]);
    expect(ended[1]?.[1].errors[0]?.cause).toBe(reason);
    expect(statusesOf(run.query)).toEqual([
      "a step: PASSED",
      "a slow step: SKIPPED",
      "a later step: SKIPPED",
      "hook: PASSED",
      "hook: PASSED",
    ]);
    expect(
      run.query.results().flatMap(({ failures }) => valuesOf(failures)),
    ).toEqual([reason, own]);
    expect(run.success).toBe(false);
  });

  test("cancelled before: the first to run (here its World's maker, then with none a Before hook or a step) stopped by the reason, its code not called; only the After hooks run, those whose World was made", async () => {
    const order: string[] = [];
    const reason = new Error("aborted");
    const controller = new AbortController();
    controller.abort(reason);
    const calls = [
      call("Before", () => void order.push("never: Before")),
      call("BeforeStep", () => void order.push("never: BeforeStep")),
      call("After", () => void order.push("After")),
      call("Given", "a step", () => void order.push("never: step")),
    ];
    const skippedSteps = [
      "a step: SKIPPED",
      "a slow step: SKIPPED",
      "a later step: SKIPPED",
    ];
    // Its World's maker is the first to run: the run's failure.
    const making = await runnerOf(calls).runScenario({
      ...scenario(feature),
      signal: controller.signal,
    });
    expect(making.success).toBe(false);
    expect(valuesOf(making.query.testRunFailures())).toEqual([reason]);
    expect(statusesOf(making.query)).toEqual([
      "hook: SKIPPED",
      ...skippedSteps,
      "hook: SKIPPED",
    ]);
    expect(order).toEqual([]);
    // No maker: the Before hook.
    const run = await createRuntime({ calls }).runScenario({
      ...scenario(feature),
      signal: controller.signal,
    });
    expect(run.success).toBe(false);
    expect(statusesOf(run.query)).toEqual([
      "hook: SKIPPED",
      ...skippedSteps,
      "hook: PASSED",
    ]);
    expect(valuesOf(run.query.results()[0]?.failures)).toEqual([reason]);
    expect(order).toEqual(["After"]);

    // No Before hook: the first step, its transformer not called either.
    const transforms: string[] = [];
    const stepsOnly = createRuntime({
      calls: [
        call("defineParameterType", {
          name: "thing",
          regexp: /a/,
          transformer: () => void transforms.push("never"),
        }),
        call("Given", "{thing} step", () => void order.push("never: step")),
      ],
    });
    const stepRun = await stepsOnly.runScenario({
      ...scenario(feature),
      signal: controller.signal,
    });
    expect(statusesOf(stepRun.query)[0]).toBe("a step: SKIPPED");
    expect(transforms).toEqual([]);
  });

  test("aborted as a step's arguments are made (in a parameter type's transformer): the step is stopped by the reason, its code not called", async () => {
    const order: string[] = [];
    const reason = new Error("aborted");
    const controller = new AbortController();
    const runner = runnerOf([
      call("defineParameterType", {
        name: "thing",
        regexp: /a/,
        transformer: (match: string) => {
          order.push("transformer");
          controller.abort(reason);
          return match;
        },
      }),
      call(
        "Given",
        "{thing} step",
        (thing: string) => void order.push(`never: step ${thing}`),
      ),
    ]);
    const run = await runner.runScenario({
      ...scenario(feature),
      signal: controller.signal,
    });
    expect(order).toEqual(["transformer"]);
    expect(statusesOf(run.query)[0]).toBe("a step: SKIPPED");
    expect(valuesOf(run.query.results()[0]?.failures)).toEqual([reason]);
  });

  test("a call's uncaught error listener, its timeout and its abort listener removed as it's stopped (a timeout, an abort), its code still running", async () => {
    let listening = 0;
    const uncaught = () => {
      listening++;
      return () => {
        listening--;
      };
    };
    const controller = new AbortController();
    let aborts = 0;
    const signal = new Proxy(controller.signal, {
      get: (target, key) => {
        const value: unknown = Reflect.get(target, key, target);
        if (key === "addEventListener") {
          aborts++;
        } else if (key === "removeEventListener") {
          aborts--;
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const pending = () => new Promise(() => {});
    const timedOut = await runnerOf(
      [call("Given", "a step", { timeout: 5 }, pending)],
      {},
      { uncaught },
    ).runScenario({ ...scenario(feature), signal });
    expect(statusesOf(timedOut.query)[0]).toBe("a step: FAILED");
    expect([listening, aborts]).toEqual([0, 0]);
    const aborted = runnerOf(
      [call("Given", "a step", { timeout: 20 }, pending)],
      {},
      {
        uncaught,
      },
    ).runScenario({ ...scenario(feature), signal });
    setTimeout(() => {
      controller.abort(new Error("aborted"));
    }, 1);
    expect(statusesOf((await aborted).query)[0]).toBe("a step: SKIPPED");
    expect([listening, aborts]).toEqual([0, 0]);
  });

  test("an uncaught error while an async step runs fails it (heard twice: once), the steps after it skipped", async () => {
    const heard: ((error: unknown) => void)[] = [];
    const uncaught = (fail: (error: unknown) => void) => {
      heard.push(fail);
      return () => {};
    };
    const thrown = new Error("thrown in a timer");
    const run = await runnerOf(
      [
        call("Given", "a step", () => {
          // As a timer's error reaches the environment: after the step's own synchronous part.
          setTimeout(() => {
            for (const fail of heard) {
              fail(thrown);
              fail(thrown);
            }
          }, 1);
          return new Promise(() => {});
        }),
        call("When", "a slow step", () => {}),
        call("Then", "a later step", () => {}),
      ],
      {},
      { uncaught },
    ).runScenario({ ...scenario(feature) });
    expect(statusesOf(run.query)).toEqual([
      "a step: FAILED",
      "a slow step: SKIPPED",
      "a later step: SKIPPED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(valuesOf(failed?.failures)).toEqual([thrown]);
  });

  test("aborted by a step's own synchronous part: it's stopped all the same", async () => {
    const controller = new AbortController();
    const reason = new Error("aborted");
    const run = await runnerOf([
      call("Given", "a step", () => {
        controller.abort(reason);
        return Promise.resolve();
      }),
    ]).runScenario({ ...scenario(feature), signal: controller.signal });
    expect(statusesOf(run.query)[0]).toBe("a step: SKIPPED");
  });
});

describe("a hook or step that skips its scenario or leaves it pending: what cleans up alone still runs", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given one
    Given two
`);
  const before = ["Before 1", "Before 2", "BeforeStep 1", "BeforeStep 2"];
  const after = ["AfterStep 2", "AfterStep 1", "After 2", "After 1"];
  const second = ["BeforeStep 1", "BeforeStep 2", "two", ...after];
  /** What runs in the plugin's style, by what said it. */
  const plugins = {
    "Before 1": ["Before 1", "After 2", "After 1"],
    // Cucumber runs the step's code all the same (only a failed BeforeStep hook stops it there).
    "BeforeStep 1": ["Before 1", "Before 2", "BeforeStep 1", ...after],
    one: [...before, "one", ...after],
    "AfterStep 2": [...before, "one", ...after],
    "After 2": [...before, "one", ...after.slice(0, 2), ...second],
  };

  test.each([
    ["@lotun/vitest-cucumber", plugins],
    // Its settings stop no group but Before's: every BeforeStep hook runs, never the step.
    [
      "@cucumber/cucumber",
      { ...plugins, "BeforeStep 1": [...before, ...after] },
    ],
  ] as const)("%s", async (convention, ran) => {
    for (const word of ["skipped", "pending"]) {
      for (const [returning, expected] of Object.entries(ran)) {
        const order: string[] = [];
        // The plugin's by its `scenario`, cucumber's by what it returns.
        const codeOf = (name: string) =>
          convention === "@lotun/vitest-cucumber"
            ? ({ scenario: { skip, pending } }: UserScenario) => {
                order.push(name);
                if (name === returning) {
                  (word === "skipped" ? skip : pending)();
                }
              }
            : () => {
                order.push(name);
                return name === returning ? word : undefined;
              };
        const made = (method: string, name: string, ...args: unknown[]) => ({
          ...call(method, ...args, codeOf(name)),
          convention,
        });
        const run = await createRuntime({
          calls: [
            ...["Before", "BeforeStep", "AfterStep", "After"].flatMap((kind) =>
              [1, 2].map((n) => made(kind, `${kind} ${String(n)}`)),
            ),
            made("Given", "one", "one"),
            made("Given", "two", "two"),
          ],
          settings: createPreset(convention).settings,
        }).runScenario({ ...scenario(feature) });
        expect(order, `${word} from ${returning}`).toEqual(expected);
        const statuses = run.query
          .testStepResults()
          .map(({ result }) => result.status);
        expect(statuses).toContain(word.toUpperCase());
        expect(statuses).not.toContain("FAILED");
        // A pending one fails its scenario (`strict`).
        expect(run.success).toBe(word === "skipped");
      }
    }
  });
});

describe("the plugin's `scenario.skip()` and `scenario.pending()`", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    Then a later step
`);
  type Code = (parameter: UserScenario) => unknown;
  /**
   * The first step's results, its code `code`, what `transformError` heard, and what the After hook got;
   * `cancel`, the run's.
   */
  const ran = async (
    code: Code,
    options: Partial<RunOptions> = {},
    { cancel, step }: { cancel?: AbortController; step?: number } = {},
  ) => {
    const heard: unknown[] = [];
    let after: InvocationResult | undefined;
    const later = vi.fn();
    const run = await runnerOf(
      [
        lotun("Given", "a step", code),
        lotun("Then", "a later step", later),
        lotun("After", ({ result }: { result: InvocationResult }) => {
          after = result;
        }),
      ],
      options,
    ).runScenario({
      ...scenario(feature),
      ...(cancel && { signal: cancel.signal }),
      ...(step !== undefined && { timeouts: { step } }),
      transformError: ({ error, stopped }) => {
        heard.push([error, stopped]);
        return error;
      },
    });
    const [first] = run.query.results();
    return {
      status: first?.result.status,
      message: first?.result.message,
      failures: first?.failures.map(({ value }) => value),
      stopped: first?.failures.map(({ stopped }) => stopped),
      after,
      heard,
      later: later.mock.calls.length,
      success: run.success,
    };
  };
  /** A step stopped by `how`, for `reason`, its code then throwing `errors`. */
  const stoppedBy = (
    how: "skipped" | "pending",
    reason?: string,
    ...errors: unknown[]
  ) => {
    const status = how.toUpperCase();
    const all = [
      new Error(
        `scenario ${how}`,
        reason === undefined ? undefined : { cause: reason },
      ),
      ...errors,
    ];
    return {
      status,
      message: reason,
      failures: all,
      stopped: all.map(() => how),
      after: { status, errors: all },
      heard: all.map((error) => [error, how]),
      later: 0,
      success: how === "skipped",
    };
  };

  test("each ends the code there, its reason the result's message and its error's cause; the host hears of it", async () => {
    const after = vi.fn();
    expect(
      await ran(({ scenario: own }) => {
        own.skip();
        after();
      }),
    ).toEqual(stoppedBy("skipped"));
    const { failures, ...noStock } = await ran(function here({
      scenario: { skip },
    }) {
      skip("no stock");
    });
    expect({ failures, ...noStock }).toEqual(stoppedBy("skipped", "no stock"));
    // At the call, not in the runtime.
    expect((failures?.[0] as Error).stack?.split("\n")[1]).toContain("here");
    const pending = stoppedBy("pending", "next week");
    const later: Code = async ({ scenario: own }) => {
      await Promise.resolve();
      own.pending("next week");
      after();
    };
    expect(await ran(later)).toEqual(pending);
    expect(await ran(later, { strict: false })).toEqual({
      ...pending,
      success: true,
    });
    expect(after).not.toHaveBeenCalled();
  });

  test("its `finally` is waited for; its error caught, the scenario is skipped all the same, by the first call", async () => {
    const order: string[] = [];
    expect(
      await ran(async ({ scenario: own }) => {
        try {
          own.skip("first");
        } finally {
          await new Promise((resolve) => setTimeout(resolve, 5));
          order.push("finally");
        }
      }),
    ).toEqual(stoppedBy("skipped", "first"));
    expect(order).toEqual(["finally"]);
    expect(
      await ran(({ scenario: own }) => {
        for (const say of [own.skip, own.pending]) {
          try {
            say(say === own.skip ? "first" : "second");
          } catch (error) {
            order.push((error as Error).message);
          }
        }
      }),
    ).toEqual(stoppedBy("skipped", "first"));
    expect(order.slice(1)).toEqual(["scenario skipped", "scenario skipped"]);
  });

  test("another error after it: skipped all the same, or pending, the error a hook's second", async () => {
    const error = new Error("the cleanup failed");
    for (const [method, how] of [
      ["skip", "skipped"],
      ["pending", "pending"],
    ] as const) {
      expect(
        await ran(({ scenario: own }) => {
          try {
            own[method]("why");
          } finally {
            throw error;
          }
        }),
      ).toEqual(stoppedBy(how, "why", error));
    }
    // A helper's, made of it.
    const wrapped = await ran(({ scenario: own }) => {
      try {
        own.skip();
      } catch (cause) {
        throw new Error("the stock check failed", { cause });
      }
    });
    expect(wrapped.status).toBe("SKIPPED");
    expect(wrapped.after?.errors.map(({ message }) => message)).toEqual([
      "scenario skipped",
      "the stock check failed",
    ]);
  });

  test("an error before it: its failure", async () => {
    const error = new Error("no server");
    expect(
      await ran(({ scenario: own }) => {
        if (feature.document) {
          throw error;
        }
        own.skip();
      }),
    ).toMatchObject({
      status: "FAILED",
      after: { status: "FAILED", errors: [error] },
    });
  });

  test("caught, the code going on: its limit ends the wait, its timeout second", async () => {
    const { status, after, success } = await ran(
      ({ scenario: own }) => {
        try {
          own.skip();
        } catch {
          return new Promise(() => {});
        }
      },
      {},
      { step: 20 },
    );
    expect([status, success]).toEqual(["SKIPPED", true]);
    expect(after?.errors.map(({ message }) => message)).toEqual([
      "scenario skipped",
      "Step timed out in 20ms",
    ]);
  });

  test("with a cancel: the first of the two counts", async () => {
    const reason = new Error("aborted");
    const wait = () => new Promise((resolve) => setTimeout(resolve, 5));
    const skippedFirst = new AbortController();
    const skip = await ran(
      async ({ scenario: own }) => {
        try {
          own.skip("no stock");
        } catch {
          skippedFirst.abort(reason);
          await wait();
        }
      },
      {},
      { cancel: skippedFirst },
    );
    expect(skip).toMatchObject({ stopped: ["skipped"], success: true });
    const cancelledFirst = new AbortController();
    const cancel = await ran(
      async ({ scenario: own }) => {
        await wait();
        cancelledFirst.abort(reason);
        own.skip("no stock");
      },
      {},
      { cancel: cancelledFirst },
    );
    expect(cancel).toMatchObject({
      status: "SKIPPED",
      stopped: ["cancelled", "cancelled"],
      success: false,
    });
    expect(cancel.after?.errors.map(({ message }) => message)).toEqual([
      "scenario cancelled",
      "scenario skipped",
    ]);
  });

  test("what the plugin's code returns says nothing, cucumber's words neither", async () => {
    for (const word of ["skipped", "pending", 42]) {
      expect(await ran(() => word)).toMatchObject({
        status: "PASSED",
        failures: [],
        later: 1,
      });
    }
  });

  test("called once its code ended: the user's error, at the call", async () => {
    let kept: UserScenario["scenario"] | undefined;
    const run = await runnerOf([
      lotun("Given", "a step", ({ scenario: own }: UserScenario) => {
        kept = own;
      }),
      lotun("Then", "a later step", function another() {
        kept?.skip();
      }),
    ]).runScenario({ ...scenario(feature) });
    const { result, failures } = run.query.results()[1] ?? {};
    expect(result?.status).toBe("FAILED");
    const error = failures?.[0]?.value as RuntimeError;
    expect(error).toBeInstanceOf(RuntimeError);
    expect(error.kind).toBe("user");
    expect(error.message).toBe(
      "scenario.skip() was called after its step or hook ended, await what calls it, and use the running step's or hook's own scenario",
    );
    expect(error.stack?.split("\n")[1]).toContain("another");
  });

  test("each throws the error `transformError` gives, a late one too; the host isn't asked about that one again", async () => {
    const heard: [message: string, stopped?: string][] = [];
    let kept: UserScenario["scenario"] | undefined;
    const thrown: unknown[] = [];
    const keeping = (say: () => unknown) => {
      try {
        say();
      } catch (error) {
        thrown.push(error);
        throw error;
      }
    };
    const runner = runnerOf([
      lotun("Given", "a step", ({ scenario: own }: UserScenario) => {
        kept = own;
      }),
      lotun("Then", "a later step", () => {
        keeping(() => kept?.pending());
      }),
      lotun("After", ({ scenario: own }: UserScenario) => {
        keeping(() => own.skip("no stock"));
      }),
    ]);
    const { query } = await runner.runScenario({
      ...scenario(feature),
      transformError: ({ error, stopped }) => {
        const { message } = error;
        heard.push(stopped ? [message, stopped] : [message]);
        return new Error(`[host] ${message}`);
      },
    });
    const late =
      "scenario.pending() was called after its step or hook ended, await what calls it, and use the running step's or hook's own scenario";
    expect(heard).toEqual([[late], ["scenario skipped", "skipped"]]);
    expect(thrown.map((error) => (error as Error).message)).toEqual([
      `[host] ${late}`,
      "[host] scenario skipped",
    ]);
    const [, step, after] = query.results();
    expect(step?.failures.map(({ value }) => value)).toEqual([thrown[0]]);
    expect(after).toMatchObject({
      result: { status: "SKIPPED", message: "no stock" },
      failures: [{ value: thrown[1], stopped: "skipped" }],
    });
  });
});

test("step hooks: BeforeStep by tags; a failing one skips the step; AfterStep in reverse", async () => {
  const feature = gherkinOf(`Feature: A
  @tagged
  Scenario: one
    Given a step
`);
  const order: string[] = [];
  const runner = runnerOf([
    call("BeforeStep", { tags: "@other" }, () => void order.push("never")),
    call("BeforeStep", "@tagged", () => void order.push("BeforeStep")),
    call("AfterStep", () => void order.push("AfterStep 1")),
    call("AfterStep", () => void order.push("AfterStep 2")),
    call("Given", "a step", () => void order.push("step")),
  ]);
  await runner.runScenario({ ...scenario(feature) });
  expect(order).toEqual(["BeforeStep", "step", "AfterStep 2", "AfterStep 1"]);

  const failing = runnerOf([
    call("BeforeStep", () => {
      throw new Error("no");
    }),
    call("Given", "a step", () => void order.push("not run")),
  ]);
  const run = await failing.runScenario({ ...scenario(feature) });
  expect(statusesOf(run.query)).toEqual(["a step: FAILED"]);
  expect(order).not.toContain("not run");
});

describe("what breaks as it's read, thrown or returned: the failure of the function it's of, the rest of the run as after any failure", () => {
  const feature = gherkinOf("Feature: A\n  Scenario: one\n    Given a step\n");
  const notText = "the thrown value can't be turned into text";
  const no = () => {
    throw new Error("no");
  };
  const unreadableError = () =>
    Object.defineProperty(new Error("x"), "message", { get: no });
  const unreadableValue = () =>
    Object.defineProperty({}, "total", { get: no, enumerable: true });

  test.for<[what: string, code: () => unknown, message: string]>([
    [
      "throws an Error whose message can't be read",
      () => {
        throw unreadableError();
      },
      notText,
    ],
    [
      "rejects with a value that can't be printed",
      async () => {
        await Promise.resolve();
        throw unreadableValue();
      },
      notText,
    ],
    [
      "returns what throws as it's read as a promise",
      () => Object.defineProperty({}, "then", { get: no }),
      "no",
    ],
  ])(
    "a step that %s: it fails, its AfterStep and After hooks run",
    async ([, code, message]) => {
      const ran: string[] = [];
      const runner = runnerOf([
        call("Given", "a step", code),
        call("AfterStep", () => void ran.push("AfterStep")),
        call("After", () => void ran.push("After")),
      ]);
      const run = await runner.runScenario({ ...scenario(feature) });
      expect(ran).toEqual(["AfterStep", "After"]);
      expect(statusesOf(run.query)).toEqual(["a step: FAILED", "hook: PASSED"]);
      expect(run.query.testRunFailures()).toEqual([]);
      const [failed] = run.query.results();
      expect(failed?.result.message).toBe(`Error: ${message}`);
      expect(failed?.failures).toMatchObject([
        { value: { message }, definition: { kind: "Step" } },
      ]);
    },
  );

  test("the support's World's maker's: its failure, an extension's After hooks run", async () => {
    const extension = {};
    const ran: string[] = [];
    const runner = createRuntime({
      calls: [
        { ...lotun("makeWorld", () => ({})), builder: extension },
        {
          ...lotun("After", () => void ran.push("After")),
          builder: extension,
        },
        lotun("makeWorld", () => {
          throw unreadableError();
        }),
        lotun("Given", "a step", () => undefined),
      ],
    });
    const run = await runner.runScenario({ ...scenario(feature) });
    expect(run.success).toBe(false);
    expect(ran).toEqual(["After"]);
    expect(run.query.testRunFailures()).toMatchObject([
      { value: { message: notText }, definition: { kind: "World" } },
    ]);
  });

  test("a run hook's: its failure, the run ends", async () => {
    const runner = runnerOf([
      call("AfterAll", async () => {
        await Promise.resolve();
        throw unreadableValue();
      }),
    ]);
    await runner.beforeAll();
    const run = await runner.afterAll();
    expect(run.success).toBe(false);
    expect(run.query.results()).toMatchObject([
      {
        result: { status: "FAILED" },
        failures: [{ value: { message: notText } }],
      },
    ]);
  });

  test("the host's `beforeDefinitionStart`'s: the failure of what it was told of", async () => {
    const ran: string[] = [];
    const runner = runnerOf([
      call("Given", "a step", () => void ran.push("step")),
      call("After", () => void ran.push("After")),
    ]);
    const run = await runner.runScenario({
      ...scenario(feature),
      beforeDefinitionStart: ({ definition }) => {
        if (definition.kind === "Step") {
          no();
        }
      },
    });
    expect(ran).toEqual(["After"]);
    expect(statusesOf(run.query)).toEqual(["a step: FAILED", "hook: PASSED"]);
  });
});

test("an undefined step whose snippet the host fails to make: the step's failure, the After hooks run, given it", async () => {
  const boom = new Error("no snippet");
  const seen: unknown[] = [];
  const runner = runnerOf(
    [
      call("After", ({ error }: { error: unknown }) => {
        seen.push(error);
      }),
    ],
    {},
    {},
    {
      settings: {
        ...pluginSettings(),
        makeSnippet: () => {
          throw boom;
        },
      },
    },
  );
  const run = await runner.runScenario({
    ...scenario(gherkinOf("Feature: A\n  Scenario: one\n    Given a step\n")),
  });
  expect(seen).toEqual([boom]);
  expect(statusesOf(run.query)).toEqual(["a step: FAILED", "hook: PASSED"]);
  expect(run.query.results()[0]?.failures).toEqual([{ value: boom }]);
  expect(run.query.testRunFailures()).toEqual([]);
});

test("a scenario that can't be planned (two parameter types take a step's text): a failed run, without a test case, which `afterAll` ends", async () => {
  const ran: string[] = [];
  const color = (name: string) =>
    call("defineParameterType", {
      name,
      regexp: /red|blue/,
      transformer: (text: string) => text,
    });
  const runner = runnerOf([
    color("one"),
    color("two"),
    call("Given", /^a (red|blue) car$/, () => undefined),
    call("AfterAll", () => void ran.push("AfterAll")),
  ]);
  const run = await runner.runScenario({
    ...scenario(
      gherkinOf("Feature: A\n  Scenario: one\n    Given a red car\n"),
    ),
  });
  expect(run).toMatchObject({
    success: false,
    willBeRetried: false,
    testCase: undefined,
  });
  expect(run.query.results()).toEqual([]);
  expect(run.query.testRunFailures()).toMatchObject([
    {
      value: {
        message: expect.stringContaining("matches multiple parameter types"),
      },
    },
  ]);
  expect((await runner.afterAll()).success).toBe(true);
  expect(ran).toEqual(["AfterAll"]);
});

test("BeforeAll and AfterAll: the run's context as `this` (here cucumber's `{ parameters }`), AfterAll in reverse, a failure kept", async () => {
  const order: unknown[] = [];
  const failure = new Error("AfterAll failed");
  const runner = runnerOf(
    [
      call("BeforeAll", function (this: { parameters: unknown }) {
        order.push(this.parameters);
      }),
      call("AfterAll", () => {
        order.push("AfterAll 1");
        throw failure;
      }),
      call("AfterAll", () => void order.push("AfterAll 2")),
    ],
    { worldParameters: { url: "x" } },
    {},
  );
  expect((await runner.beforeAll()).success).toBe(true);
  const afterAll = await runner.afterAll();
  expect(order).toEqual([{ url: "x" }, "AfterAll 2", "AfterAll 1"]);
  expect(afterAll.success).toBe(false);
  expect(
    afterAll.query.results().map(({ failures }) => valuesOf(failures)),
  ).toEqual([[], [failure]]);
});

describe("a run hook's `on`: the worker's or the coordinator's", () => {
  test("no coordinator by the plugin's preset's settings: a coordinator's hook refused as the runtime is made (cucumber's: the plugin's convention reads no `on`)", () => {
    for (const made of [call]) {
      for (const method of ["BeforeAll", "AfterAll"]) {
        expect(() =>
          createRuntime({
            calls: [made(method, { on: "COORDINATOR" }, () => undefined)],
          }),
        ).toThrow(`${method}({ on: "COORDINATOR" }) isn't supported`);
      }
    }
  });

  test("no coordinator by the host's settings (here cucumber's preset's, changed): a coordinator's hook refused as the runtime is made", () => {
    expect(() =>
      createRuntime({
        calls: [call("BeforeAll", { on: "COORDINATOR" }, () => undefined)],
        settings: {
          ...createPreset("@cucumber/cucumber").settings,
          coordinator: false,
        },
      }),
    ).toThrow(`BeforeAll({ on: "COORDINATOR" }) isn't supported`);
  });

  test("cucumber's preset's settings take them; `beforeAll` and `afterAll` run the hooks their `filter` takes (each one's name and target, cucumber's default the worker), every one without", async () => {
    const order: string[] = [];
    const hook = (method: string, name: string, on?: string) =>
      call(method, { name, ...(on && { on }) }, () => void order.push(name));
    const calls = [
      hook("BeforeAll", "coordinator's", "COORDINATOR"),
      hook("BeforeAll", "worker's", "WORKER"),
      hook("BeforeAll", "default"),
      hook("AfterAll", "first", "COORDINATOR"),
      hook("AfterAll", "second"),
      hook("AfterAll", "third", "COORDINATOR"),
    ];
    const { settings } = createPreset("@cucumber/cucumber");
    const coordinator = createRuntime({ calls, settings });
    const seen: unknown[] = [];
    await coordinator.beforeAll({
      filter: (taken) => {
        seen.push(taken);
        return taken.on === "COORDINATOR";
      },
    });
    await coordinator.afterAll({ filter: ({ on }) => on === "COORDINATOR" });
    // Each hook's message too, its own (its id, its place).
    const hookOf = (name: string) =>
      coordinator.supportMessages().find(({ hook }) => hook?.name === name)
        ?.hook;
    expect(seen).toEqual([
      {
        kind: "BeforeAll",
        name: "coordinator's",
        on: "COORDINATOR",
        hook: hookOf("coordinator's"),
      },
      {
        kind: "BeforeAll",
        name: "worker's",
        on: "WORKER",
        hook: hookOf("worker's"),
      },
      {
        kind: "BeforeAll",
        name: "default",
        on: "WORKER",
        hook: hookOf("default"),
      },
    ]);
    expect(hookOf("default")).toBeDefined();
    expect(order).toEqual(["coordinator's", "third", "first"]);
    order.length = 0;
    const worker = createRuntime({ calls, settings });
    await worker.beforeAll({ filter: ({ on }) => on === "WORKER" });
    await worker.afterAll({ filter: ({ name }) => name !== "third" });
    await worker.beforeAll();
    await worker.afterAll();
    expect(order).toEqual([
      "worker's",
      "default",
      "second",
      "first",
      "coordinator's",
      "worker's",
      "default",
      "third",
      "second",
      "first",
    ]);
  });
});

describe("the host's around: each run's code inside the host's own", () => {
  /** An around that records what it's told (`seen`), as `toSeen` reads it, and runs the code. */
  const recording =
    <Info>(seen: unknown[], toSeen: (info: Info) => unknown): Around<Info> =>
    async (info, run) => {
      seen.push(toSeen(info));
      await run();
    };

  test("each kind is told what it runs: a step its text, keyword, step definition and ids; a hook its kind, its message or (a step hook) its tag expression and place", async () => {
    const feature = gherkinOf(`Feature: A
  @x
  Scenario: one
    Given a step
`);
    const seen: unknown[] = [];
    const runtime = runnerOf([
      call("BeforeAll", { name: "start" }, () => undefined),
      lotun("AfterAll", () => undefined),
      call("Before", { name: "setup" }, () => undefined),
      lotun("After", () => undefined),
      lotun("BeforeStep", { tags: "@x" }, () => undefined),
      lotun("AfterStep", () => undefined),
      lotun("Given", "a {word}", () => undefined),
    ]);
    const runHook = recording<{ kind: string; name?: string; on: string }>(
      seen,
      ({ kind, name, on }) => ({ kind, name, on }),
    );
    await runtime.beforeAll({ around: runHook });
    const run = await runtime.runScenario({
      ...scenario(feature),
      around: recording<ScenarioInfo>(seen, (info) => {
        switch (info.kind) {
          case "Step":
            return {
              kind: info.kind,
              text: info.text,
              keyword: info.keyword,
              pickleStep: info.pickleStep.text,
              pickle: info.pickle.name,
              pattern: info.stepDefinition.pattern.source,
              ids: [info.testStepId, info.testCaseStartedId].every(
                (id) => typeof id === "string" && id !== "",
              ),
            };
          case "Before":
          case "After":
            return {
              kind: info.kind,
              name: info.hook.name,
              pickle: info.pickle.name,
            };
          default:
            return {
              kind: info.kind,
              tagExpression: info.tagExpression,
              sourceReference: info.sourceReference,
              pickleStep: info.pickleStep.text,
            };
        }
      }),
    });
    await runtime.afterAll({ around: runHook });
    expect(run.success).toBe(true);
    const sourceReference = { uri: at.uri, location: { line: at.line } };
    expect(seen).toEqual([
      { kind: "BeforeAll", name: "start", on: "WORKER" },
      { kind: "Before", name: "setup", pickle: "one" },
      {
        kind: "BeforeStep",
        tagExpression: "@x",
        sourceReference,
        pickleStep: "a step",
      },
      {
        kind: "Step",
        text: "Given a step",
        keyword: "Given ",
        pickleStep: "a step",
        pickle: "one",
        pattern: "a {word}",
        ids: true,
      },
      {
        kind: "AfterStep",
        tagExpression: undefined,
        sourceReference,
        pickleStep: "a step",
      },
      { kind: "After", name: undefined, pickle: "one" },
      { kind: "AfterAll", name: undefined, on: "WORKER" },
    ]);
  });

  test("the code's outcome is the result: an around that swallows a failure leaves it failed, one that fails while the code passed fails it with its own error", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a failing step
    Given a step
`);
    const failure = new Error("the code's");
    const hostFailure = new Error("the host's");
    const runtime = runnerOf([
      lotun("Given", "a failing step", () => {
        throw failure;
      }),
      lotun("Given", "a step", () => undefined),
      lotun("After", () => undefined),
    ]);
    const run = await runtime.runScenario({
      ...scenario(feature),
      around: async ({ kind }, run) => {
        if (kind === "Step") {
          await run().catch(() => undefined);
          return;
        }
        await run();
        throw hostFailure;
      },
    });
    expect(statusesOf(run.query)).toEqual([
      "a failing step: FAILED",
      "a step: SKIPPED",
      "hook: FAILED",
    ]);
    expect(
      run.query
        .testStepResults()
        .map(({ result, failures }) => [result.message, valuesOf(failures)]),
    ).toEqual([
      ["Error: the code's", [failure]],
      [undefined, []],
      ["Error: the host's", [hostFailure]],
    ]);
  });

  test("what the runtime doesn't run reaches no around: a step skipped after a failure, an undefined one", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a failing step
    Given a step
  Scenario: two
    Given an undefined step
`);
    const seen: unknown[] = [];
    const runtime = runnerOf([
      lotun("Given", "a failing step", () => {
        throw new Error("failed");
      }),
      lotun("Given", "a step", () => undefined),
    ]);
    const around = recording<ScenarioInfo>(seen, (info) =>
      info.kind === "Step" ? info.text : info.kind,
    );
    await runtime.runScenario({ ...scenario(feature, 0), around });
    await runtime.runScenario({ ...scenario(feature, 1), around });
    expect(seen).toEqual(["Given a failing step"]);
  });

  test("`beforeAll` and `afterAll` take a `filter` and an around; a run hook's around failing while its code passed fails the run", async () => {
    const order: string[] = [];
    // Cucumber's convention: ours takes no name.
    const hook = (method: string, name: string) =>
      call(method, { name }, () => void order.push(name));
    const runtime = runnerOf([
      hook("BeforeAll", "first"),
      hook("BeforeAll", "second"),
      hook("AfterAll", "third"),
      hook("AfterAll", "fourth"),
    ]);
    const around: Around<{ name: string | undefined }> = async (
      { name },
      run,
    ) => {
      order.push(`around ${String(name)}`);
      await run();
    };
    expect(
      (
        await runtime.beforeAll({
          filter: ({ name }) => name === "second",
          around,
        })
      ).success,
    ).toBe(true);
    expect((await runtime.afterAll({ around })).success).toBe(true);
    expect(order).toEqual([
      "around second",
      "second",
      "around fourth",
      "fourth",
      "around third",
      "third",
    ]);
    const error = new Error("the host's");
    const failed = await runtime.beforeAll({
      filter: ({ name }) => name === "first",
      around: async (_hook, run) => {
        await run();
        throw error;
      },
    });
    expect(failed.success).toBe(false);
    expect(
      failed.query.results().map(({ failures }) => valuesOf(failures)),
    ).toEqual([[error]]);
  });
});

test("defaults: a runtime of its support code's calls alone (cucumber's options and timeouts, no context, no World, random ids)", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  const seen: unknown[] = [];
  const runtime = createRuntime({
    calls: [
      lotun(
        "BeforeAll",
        ({ context }: { context: unknown }) => void seen.push(context),
      ),
      lotun(
        "Given",
        "a step",
        ({ world }: { world: unknown }) => void seen.push(world),
      ),
    ],
  });
  expect((await runtime.beforeAll()).success).toBe(true);
  const run = await runtime.runScenario({ ...scenario(feature) });
  expect(run.success).toBe(true);
  expect(statusesOf(run.query)).toEqual(["a step: PASSED"]);
  // No context, no World.
  expect(seen).toEqual([undefined, undefined]);
  expect((await runtime.afterAll()).success).toBe(true);
});

test("`parallelCanAssign`: a `setParallelCanAssign` call's function's answer (the last call's), else always; never asked by the runtime itself", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  const { pickle } = scenario(feature);
  expect(createRuntime({ calls: [] }).parallelCanAssign(pickle, [pickle])).toBe(
    true,
  );
  const asked: (readonly Pickle[])[] = [];
  const runtime = createRuntime({
    calls: [
      call("setParallelCanAssign", () => false),
      call(
        "setParallelCanAssign",
        (_pickle: Pickle, inProgress: readonly Pickle[]) => {
          asked.push(inProgress);
          return inProgress.length === 0;
        },
      ),
      call("Given", "a step", () => undefined),
    ],
  });
  await runtime.beforeAll();
  await runtime.runScenario({ ...scenario(feature) });
  expect(asked).toEqual([]);
  expect(runtime.parallelCanAssign(pickle, [])).toBe(true);
  expect(runtime.parallelCanAssign(pickle, [pickle])).toBe(false);
  expect(asked).toEqual([[], [pickle]]);
});

test("`parallelCanAssign`: the function's answer read as cucumber's coordinator reads it (truthy: yes; `undefined` no), always a boolean", () => {
  const { pickle } = scenario(
    gherkinOf(`Feature: A
  Scenario: one
    Given a step
`),
  );
  const answerOf = (answer: unknown) =>
    createRuntime({
      calls: [call("setParallelCanAssign", () => answer)],
    }).parallelCanAssign(pickle, []);
  expect([undefined, null, 0, "", 1, {}].map(answerOf)).toEqual([
    false,
    false,
    false,
    false,
    true,
    true,
  ]);
});

describe("a hook's tags compiled by its call's convention (its rules' `compileTags`)", () => {
  const feature = gherkinOf(`Feature: A
  @smoke @slow
  Scenario: one
    Given a step
`);
  /** A host's syntax: `&&`-joined tags that must all be there. */
  const allOf = (expression: string) => {
    if (expression.includes(" and ")) {
      throw new Error(`not this syntax: ${expression}`);
    }
    const names = expression.split("&&").map((name) => name.trim());
    return {
      evaluate: (tags: string[]) => names.every((name) => tags.includes(name)),
    };
  };

  test("a `\"@lotun/vitest-cucumber\"` hook's by the host's change of its preset's convention, a cucumber hook's by cucumber's", async () => {
    const order: string[] = [];
    const runtime = createRuntime({
      calls: [
        lotun(
          "Before",
          { tags: "@smoke && @slow" },
          () => void order.push("lotun Before"),
        ),
        lotun(
          "Before",
          { tags: "@smoke && @other" },
          () => void order.push("never"),
        ),
        lotun(
          "BeforeStep",
          { tags: "@slow" },
          () => void order.push("lotun BeforeStep"),
        ),
        call(
          "Before",
          "@smoke and not @other",
          () => void order.push("cucumber Before"),
        ),
        call("Given", "a step", () => void order.push("step")),
      ],
      conventions: conventionsWith("@lotun/vitest-cucumber", (own) => ({
        ...own,
        compileTags: allOf,
      })),
    });
    await runtime.runScenario({ ...scenario(feature) });
    expect(order).toEqual([
      "lotun Before",
      "cucumber Before",
      "lotun BeforeStep",
      "step",
    ]);
  });

  test("the presets' conventions as they are, each by its own: a `\"@lotun/vitest-cucumber\"` hook's Vitest's tag expressions, a cucumber hook's cucumber's", async () => {
    const order: string[] = [];
    const runtime = createRuntime({
      calls: [
        lotun(
          "Before",
          { tags: "@smoke && !@other" },
          () => void order.push("lotun Before"),
        ),
        lotun(
          "Before",
          { tags: "@sm* && @other" },
          () => void order.push("never"),
        ),
        lotun(
          "BeforeStep",
          { tags: "@sl*" },
          () => void order.push("lotun BeforeStep"),
        ),
        call(
          "Before",
          "@smoke and not @other",
          () => void order.push("cucumber Before"),
        ),
        call("Given", "a step", () => void order.push("step")),
      ],
    });
    await runtime.runScenario({ ...scenario(feature) });
    expect(order).toEqual([
      "lotun Before",
      "cucumber Before",
      "lotun BeforeStep",
      "step",
    ]);
    // Vitest's `&&` isn't cucumber's syntax.
    expect(() =>
      createRuntime({
        calls: [call("Before", "@smoke && @slow", () => undefined)],
      }),
    ).toThrow(expect.objectContaining({ message: "Before can't be defined" }));
  });

  test("an expression the compiler refuses is the runtime's error, at its call, the compiler's error its cause", () => {
    const build = (method: string) =>
      createRuntime({
        calls: [lotun(method, { tags: "@a and @b" }, () => undefined)],
        conventions: conventionsWith("@lotun/vitest-cucumber", (own) => ({
          ...own,
          compileTags: allOf,
        })),
      });
    for (const method of ["BeforeStep", "Before"]) {
      expect(() => build(method)).toThrow(
        expect.objectContaining({
          message: `${method} can't be defined`,
          cause: expect.objectContaining({
            message: "not this syntax: @a and @b",
          }),
        }),
      );
    }
  });
});

describe("a host's conventions and settings (`createRuntime`'s `conventions` and `settings`): the caller's, as given", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    And a step nobody defined
`);
  const snippetsOf = (query: Query) =>
    query
      .envelopes()
      .flatMap(({ suggestion }) =>
        suggestion ? suggestion.snippets.map(({ code }) => code) : [],
      );

  test("a preset's convention changed by a spread: the members given, the preset's others kept", async () => {
    const seen: unknown[] = [];
    const world = { name: "the World" };
    const conventions = conventionsWith("@lotun/vitest-cucumber", (own) => ({
      ...own,
      parseArguments: {
        ...own.parseArguments,
        runHook: () => {
          throw new RuntimeError("no run hooks in this host", { kind: "user" });
        },
      },
    }));
    await createRuntime({
      calls: [
        lotun("makeWorld", () => world),
        lotun(
          "Given",
          "a step",
          ({ world: first }: { world: unknown }) => void seen.push(first),
        ),
      ],
      conventions,
    }).runScenario({ ...scenario(feature) });
    // Its own `call` and `parseArguments.step` still: the World first.
    expect(seen).toEqual([world]);
    expect(() =>
      createRuntime({
        calls: [lotun("BeforeAll", () => undefined)],
        conventions,
      }),
    ).toThrow(
      expect.objectContaining({ message: "no run hooks in this host" }),
    );
  });

  test("a host's reader calling a preset's own: its checks, then what the host makes of what it read", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 20));
    /** Cucumber's `setDefaultTimeout` checked by cucumber's reader, then taken as none. */
    const conventions = conventionsWith("@cucumber/cucumber", (own) => ({
      ...own,
      parseArguments: {
        ...own.parseArguments,
        timeouts: (method, args) => {
          own.parseArguments.timeouts(method, args);
          return {
            timeouts: { hook: 0, globalHook: 0, step: 0 },
          };
        },
      },
    }));
    const run = await createRuntime({
      calls: [call("setDefaultTimeout", 5), call("Given", "a step", slow)],
      conventions,
    }).runScenario({ ...scenario(feature) });
    expect(run.query.results()[0]?.result.status).toBe("PASSED");
    expect(() =>
      createRuntime({
        calls: [call("setDefaultTimeout", "5s")],
        conventions,
      }),
    ).toThrow(
      expect.objectContaining({
        message:
          "setDefaultTimeout's first argument should be a number of milliseconds",
      }),
    );
    // Our preset's reader (its code the World first).
    const seen: unknown[] = [];
    const world = { name: "the World" };
    const parsed: unknown[] = [];
    const own = await createRuntime({
      calls: [
        lotun("makeWorld", () => world),
        lotun(
          "Given",
          "a",
          ({ world: first }: { world: unknown }) => void seen.push(first),
        ),
      ],
      conventions: conventionsWith("@lotun/vitest-cucumber", (lotunRules) => ({
        ...lotunRules,
        parseArguments: {
          ...lotunRules.parseArguments,
          step: (method, args) => {
            const read = lotunRules.parseArguments.step(method, args);
            parsed.push(read.pattern);
            return { ...read, pattern: `${String(read.pattern)} step` };
          },
        },
      })),
    }).runScenario({ ...scenario(feature) });
    expect(parsed).toEqual(["a"]);
    expect(own.query.results()[0]?.result.status).toBe("PASSED");
    expect(seen).toEqual([world]);
  });

  test("a convention of the host's own, next to the presets': its calls read and called by its rules", async () => {
    const seen: unknown[][] = [];
    const world = { name: "the World" };
    const cucumber = createPreset("@cucumber/cucumber");
    const runtime = createRuntime({
      calls: [
        { ...call("makeWorld", () => world), convention: "world-last" },
        {
          ...call(
            "Given",
            "a step",
            (...args: unknown[]) => void seen.push(args),
          ),
          convention: "world-last",
        },
      ],
      conventions: {
        ...presetConventions(),
        "world-last": {
          ...cucumber.convention,
          parseArguments: {
            ...cucumber.convention.parseArguments,
            makeWorld: (_method, [makeWorld]) => ({
              makeWorld: makeWorld as () => unknown,
            }),
          },
          call: (_code, { parameters }, madeWorld) => ({
            args: [...parameters, madeWorld],
            thisArg: undefined,
          }),
          stepData: () => [],
          callback: false,
        },
      },
      settings: {
        ...cucumber.settings,
        makeSnippet: (functionName) => `${functionName}: world last`,
      },
    });
    const run = await runtime.runScenario({ ...scenario(feature) });
    expect(seen).toEqual([[world]]);
    expect(snippetsOf(run.query)).toEqual(["Given: world last"]);
  });

  test("a convention of the host's own: its rules as given (here the plugin's preset's convention, spread)", async () => {
    const seen: unknown[][] = [];
    const world = { name: "the World" };
    await createRuntime({
      calls: [
        { ...call("makeWorld", () => world), convention: "mine" },
        {
          ...call(
            "Given",
            "a step",
            (...args: unknown[]) => void seen.push(args),
          ),
          convention: "mine",
        },
      ],
      conventions: {
        mine: { ...createPreset("@lotun/vitest-cucumber").convention },
      },
    }).runScenario({ ...scenario(feature) });
    // The plugin's: one object, the World, the scenario, the step, its signal.
    const [pickle] = feature.pickles;
    expect(seen).toEqual([
      [
        {
          world,
          scenario: {
            pickle,
            gherkinDocument: feature.document,
            skip: expect.any(Function),
            pending: expect.any(Function),
          },
          step: {
            pickle: pickle?.steps[0],
            dataTable: undefined,
            docString: undefined,
          },
          signal: expect.any(AbortSignal),
        },
      ],
    ]);
  });

  describe("what a run starts with: `settings`, a preset's as they are or changed", () => {
    const settingsFeature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    Given another step
`);
    /** A World as cucumber's convention's code has it. */
    type Seen = { parameters: unknown; log(text: string): void };

    test("cucumber's preset's: its `World` (cucumber's attachment manager, a clone of the world parameters), a context of `{ parameters }`, 5000 ms, its snippets", async () => {
      const delays: number[] = [];
      const timers = {
        ...currentTimers(),
        setTimeout: (callback: () => void, milliseconds: number) => {
          delays.push(milliseconds);
          return setTimeout(callback, milliseconds);
        },
      };
      const seen: unknown[] = [];
      const worldParameters = { answer: 42 };
      const runtime = createRuntime({
        calls: [
          call("BeforeAll", function (this: unknown) {
            seen.push(this);
          }),
          // Async: a promise's timeout is a timer (the default's 5000 ms).
          call("Given", "a step", async function (this: Seen) {
            seen.push(this);
            this.log("hello");
            await Promise.resolve();
          }),
        ],
        options: { worldParameters },
        settings: createPreset("@cucumber/cucumber").settings,
        environment: { timers },
      });
      expect((await runtime.beforeAll()).success).toBe(true);
      const run = await runtime.runScenario({ ...scenario(settingsFeature) });
      const [context, world] = seen as [unknown, Seen];
      expect(context).toEqual({ parameters: worldParameters });
      expect(world).toBeInstanceOf(RuntimeWorld);
      expect(world.parameters).toEqual(worldParameters);
      expect(world.parameters).not.toBe(worldParameters);
      expect(run.query.attachments()).toMatchObject([
        { body: "hello", mediaType: "text/x.cucumber.log+plain" },
      ]);
      expect(delays).toContain(5000);
      expect(snippetsOf(run.query)).toEqual([
        expect.stringContaining("Given('another step', () => {"),
      ]);
    });

    test("a `setWorldConstructor` call: the class made with cucumber's World options; a later `makeWorld` call's World instead (the last call's)", async () => {
      class Custom {
        readonly options: { parameters: unknown };

        constructor(options: { parameters: unknown }) {
          this.options = options;
        }
      }
      const seen: unknown[] = [];
      const step = call("Given", "a step", function (this: unknown) {
        seen.push(this);
      });
      const worldOf = async (calls: SupportCall[]) => {
        seen.length = 0;
        await createRuntime({
          calls: [...calls, step],
          options: { worldParameters: { answer: 42 } },
          settings: createPreset("@cucumber/cucumber").settings,
        }).runScenario({ ...scenario(settingsFeature) });
        return seen[0];
      };
      const custom = await worldOf([call("setWorldConstructor", Custom)]);
      expect(custom).toBeInstanceOf(Custom);
      expect((custom as Custom).options).toEqual({
        attach: expect.any(Function) as unknown,
        log: expect.any(Function) as unknown,
        link: expect.any(Function) as unknown,
        parameters: { answer: 42 },
      });
      expect(
        await worldOf([
          call("setWorldConstructor", Custom),
          lotun("makeWorld", () => "made"),
        ]),
      ).toBe("made");
    });

    test("the plugin's preset's: no World, no context, no default timeout", async () => {
      const seen: unknown[] = [];
      const runtime = createRuntime({
        calls: [
          call("BeforeAll", function (this: unknown) {
            seen.push(this);
          }),
          call("Given", "a step", function (this: unknown) {
            seen.push(this);
          }),
        ],
        settings: createPreset("@lotun/vitest-cucumber").settings,
      });
      await runtime.beforeAll();
      await runtime.runScenario({ ...scenario(settingsFeature) });
      expect(seen).toEqual([undefined, undefined]);
    });

    test("a preset's settings changed by a spread: the keys given, the preset's others kept", async () => {
      const seen: unknown[] = [];
      const run = await createRuntime({
        calls: [
          call("Given", "a step", function (this: unknown) {
            seen.push(this);
          }),
        ],
        settings: {
          ...createPreset("@cucumber/cucumber").settings,
          makeSnippet: (functionName) => `${functionName}: mine`,
        },
      }).runScenario({ ...scenario(settingsFeature) });
      expect(seen[0]).toBeInstanceOf(RuntimeWorld);
      expect(snippetsOf(run.query)).toEqual(["Given: mine"]);
    });
  });

  test("a name the caller gave no convention: the runtime's error as it's made, a preset's name too", () => {
    const thrownBy = (options: Parameters<typeof newRuntime>[0]) => {
      try {
        newRuntime(options);
      } catch (error) {
        return error;
      }
      return undefined;
    };
    const step = call("Given", "a step", () => undefined);
    for (const [noConvention, name] of [
      [
        thrownBy({
          calls: [{ ...step, convention: "other" }],
          conventions: presetConventions(),
          settings: pluginSettings(),
        }),
        "other",
      ],
      [
        thrownBy({
          calls: [step],
          conventions: {
            "@lotun/vitest-cucumber": createPreset("@lotun/vitest-cucumber")
              .convention,
          },
          settings: pluginSettings(),
        }),
        "@cucumber/cucumber",
      ],
    ] as const) {
      expect(noConvention).toMatchObject({ kind: "internal" });
      expect((noConvention as Error).message).toBe(`no convention "${name}"`);
    }
  });
});

test("each failure names the function that failed: its kind, its place", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given 1 step`);
  const throwing = (method: string, ...args: unknown[]) =>
    lotun(method, ...args, () => {
      throw "boom";
    });
  const step = lotun("Given", "{int} step", () => undefined);
  const color = [
    lotun("defineParameterType", {
      name: "color",
      regexp: /\d/,
      transformer: () => {
        throw "boom";
      },
    }),
    lotun("Given", "{color} step", () => undefined),
  ];
  const cases: [string, SupportCall[]][] = [
    ["Step", [throwing("Given", "{int} step")]],
    ["ParameterType", color],
    ["Before", [throwing("Before"), step]],
    ["After", [throwing("After"), step]],
    ["BeforeStep", [throwing("BeforeStep"), step]],
    ["AfterStep", [throwing("AfterStep"), step]],
    ["World", [throwing("makeWorld"), step]],
    ["Context", [throwing("makeContext"), step]],
    ["BeforeAll", [throwing("BeforeAll")]],
    ["AfterAll", [throwing("AfterAll")]],
  ];
  for (const [kind, calls] of cases) {
    const runner = runnerOf(calls);
    const before = await runner.beforeAll();
    const { query } =
      kind === "BeforeAll" || kind === "Context"
        ? before
        : kind === "AfterAll"
          ? await runner.afterAll()
          : await runner.runScenario({ ...scenario(feature) });
    const failures = [
      ...query.results().flatMap(({ failures }) => failures),
      ...query.testRunFailures(),
    ];
    expect(failures).toEqual([
      { value: "boom", definition: expect.objectContaining({ kind }) },
    ]);
  }
  // A context first needed by a scenario (no `beforeAll` before it): the scenario's failure.
  const { query } = await runnerOf([
    throwing("makeContext"),
    lotun("makeWorld", () => ({})),
    step,
  ]).runScenario({ ...scenario(feature) });
  expect(query.testRunFailures()).toEqual([
    { value: "boom", definition: expect.objectContaining({ kind: "Context" }) },
  ]);
});

test("an around's failure names what it ran around", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step`);
  const hostFailure = new Error("the host's");
  const { query } = await runnerOf([
    lotun("Given", "a step", () => undefined),
  ]).runScenario({
    ...scenario(feature),
    around: async (_info, run) => {
      await run();
      throw hostFailure;
    },
  });
  expect(query.results()[0]?.failures).toEqual([
    {
      value: hostFailure,
      definition: expect.objectContaining({
        kind: "Step",
        text: "Given a step",
      }),
    },
  ]);
});
