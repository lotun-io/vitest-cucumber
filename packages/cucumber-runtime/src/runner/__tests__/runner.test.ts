import { World } from "@cucumber/cucumber";
import {
  AttachmentContentEncoding,
  IdGenerator,
  type Pickle,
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
import type { Around, CurrentDefinition } from "../../types/around.ts";
import type { DocString } from "../../types/docString.ts";
import type { Query } from "../../types/query.ts";
import type { RunOptions } from "../../types/run.ts";
import type { RuntimeEnvironment } from "../../types/runtimeEnvironment.ts";
import type { Code, SupportCall } from "../../types/supportCode.ts";
import { runtimeErrorKind, runtimeUserError } from "../../utils/errors.ts";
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
              (context: { parameters?: unknown } | undefined) =>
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
const scenario = (feature: FeatureGherkin, index = 0) =>
  [feature.document, feature.pickles[index] as Pickle] as const;

describe("a scenario", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When it fails
    Then a later step
`);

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
    const run = await runner.runScenario(...scenario(feature));
    // An After hook's `error` is the failing step's, a step skipped after it keeping it
    // (cucumber-js#3032's fix of cucumber-js#3029).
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
    expect(failed?.failures).toEqual([failure]);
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
    const run = await runner.runScenario(...scenario(feature));
    expect(statusesOf(run.query)).toEqual([
      "a step: PASSED",
      "it fails: FAILED",
      "a later step: SKIPPED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.result.message).toBe("Error: { code: 1 }");
    expect(failed?.failures).toEqual([noPrototype]);
  });

  test("a hook's result is a copy of its own: writing to it changes nothing of the run's, either way", async () => {
    const seen: string[] = [];
    const runner = runnerOf([
      call("After", ({ result }: { result: { status: string } }) => {
        seen.push(result.status);
        result.status = result.status === "FAILED" ? "PASSED" : "FAILED";
      }),
      call(
        "AfterStep",
        ({ result }: { result: { status: string; duration: object } }) => {
          result.status = "PASSED";
          result.duration = {};
        },
      ),
      call("Given", "a step", () => undefined),
      call("When", "it fails", () => {
        throw new Error("no");
      }),
      call("Then", "a later step", () => undefined),
    ]);
    // A failing scenario stays failed, its steps' results as they ran.
    const failing = await runner.runScenario(...scenario(feature));
    expect(failing.success).toBe(false);
    expect(statusesOf(failing.query)).toContain("it fails: FAILED");
    expect(seen).toEqual(["FAILED"]);
  });

  test("an After hook marking a passing scenario's result FAILED changes nothing (its copy)", async () => {
    const passing = gherkinOf(`Feature: A
  Scenario: s
    Given a step
`);
    const runner = runnerOf([
      call("After", ({ result }: { result: { status: string } }) => {
        result.status = "FAILED";
      }),
      call("Given", "a step", () => undefined),
    ]);
    const run = await runner.runScenario(...scenario(passing));
    expect(run.success).toBe(true);
    expect(statusesOf(run.query)).toContain("a step: PASSED");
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
  const undefinedRun = await runner.runScenario(...scenario(feature, 0));
  expect(statusesOf(undefinedRun.query)).toEqual([
    "nobody defined this: UNDEFINED",
  ]);
  expect(undefinedRun.success).toBe(false);
  expect(
    statusesOf((await runner.runScenario(...scenario(feature, 1))).query),
  ).toEqual(["twice: AMBIGUOUS"]);
  expect((await runner.runScenario(...scenario(feature, 2))).success).toBe(
    false,
  );
  expect(
    (
      await runnerOf(calls, { strict: false }).runScenario(
        ...scenario(feature, 2),
      )
    ).success,
  ).toBe(true);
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
  const run = await runner.runScenario(...scenario(feature));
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
  expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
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
    const run = await runner.runScenario(...scenario(feature));
    expect(statusesOf(run.query)).toEqual(["a red ball: FAILED"]);
    expect(run.success).toBe(false);
    expect(ran).toBe(false);
    const [failed] = run.query.results();
    expect(failed?.result.message).toBe(`Error: ${String(thrown)}`);
    expect(failed?.failures).toEqual([thrown]);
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
  const run = await runner.runScenario(...scenario(feature));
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
  const run = await runner.runScenario(...scenario(feature));
  expect(run.success).toBe(true);
  // After its test case: no step running.
  expect(attachLater).toThrow(notRunning);
  expect(run.query.attachments()).toEqual([]);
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
  const run = await runner.runScenario(...scenario(feature));
  expect(run.success).toBe(false);
  expect(run.query.testRunFailures()).toEqual([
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
      await settled(runnerOf(calls).runScenario(...scenario(feature)))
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
      defaultTimeouts: { test: milliseconds, hook: milliseconds },
    },
  });
  /** The settings' default timeouts, 5 ms. */
  const fast = defaultTimeoutsOf(5);

  test("the settings' default timeout, unless a definition has its own", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 50));
    const resultWith = async (calls: SupportCall[]) =>
      (
        await settled(
          runnerOf(calls, {}, {}, fast).runScenario(...scenario(feature)),
        )
      ).query.results()[0]?.result;
    expect(
      (await resultWith([call("Given", "a step", slow)]))?.message,
    ).toContain(
      "function timed out, ensure the promise resolves within 5 milliseconds",
    );
    expect(
      (await resultWith([call("Given", "a step", { timeout: 1000 }, slow)]))
        ?.status,
    ).toBe("PASSED");
  });

  test("a definition's own timeout: none in `\"@lotun/vitest-cucumber\"` (a hook's options but `tags` not read, the default applies; a step takes no options), cucumber's 0 at once and -1 none", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 20));
    // A default timeout the code outlasts (`fast`): only "none" passes.
    const resultWith = async (calls: SupportCall[]) =>
      (
        await settled(
          runnerOf(calls, {}, {}, fast).runScenario(...scenario(feature)),
        )
      ).query.results()[0]?.result;
    const defaultTimedOut =
      "function timed out, ensure the promise resolves within 5 milliseconds";
    // A hook's: the Before hook's result, then the step's with its BeforeStep hook.
    const step = lotun("Given", "a step", () => undefined);
    expect(
      (await resultWith([lotun("Before", { timeout: 1000 }, slow), step]))
        ?.message,
    ).toContain(defaultTimedOut);
    expect(
      (await resultWith([lotun("BeforeStep", { timeout: 1000 }, slow), step]))
        ?.message,
    ).toContain(defaultTimedOut);
    expect(() =>
      runnerOf([lotun("Given", "a step", { timeout: 1000 }, slow)]),
    ).toThrow("Given's second argument should be its code (a function)");
    expect(
      (await resultWith([call("Given", "a step", { timeout: 0 }, slow)]))
        ?.message,
    ).toContain(
      "function timed out, ensure the promise resolves within 0 milliseconds",
    );
    expect(
      (await resultWith([call("Given", "a step", { timeout: -1 }, slow)]))
        ?.status,
    ).toBe("PASSED");
  });

  test("a definition without its own timeout: none by default (the plugin's preset's settings), the settings' default timeout in both conventions (a run hook's and the context's maker's too), a negative one none", async () => {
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
            await settled(runtime.runScenario(...scenario(feature)))
          ).query.results()[0]?.result.status === "PASSED",
        );
      }
      return passed;
    };
    expect(await passing()).toEqual([true, true, true, true]);
    expect(await passing(fast)).toEqual([false, false, false, false]);
    expect(await passing(defaultTimeoutsOf(-1))).toEqual([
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
            await settled(runtime.runScenario(...scenario(feature)))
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
    ).toContain(
      "function timed out, ensure the promise resolves within 5 milliseconds",
    );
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
          (_world: unknown, { dataTable }: { dataTable: unknown }) =>
            void got.push(dataTable),
        ),
      ],
      {},
      {},
      setup,
    );

  test("the presets' conventions: a table the runtime's `DataTable`, cucumber's doc string its text", async () => {
    const got: unknown[] = [];
    const { query } = await runnerWith(got).runScenario(...scenario(feature));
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
    }).runScenario(...scenario(feature));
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

describe('a call\'s `convention: "@lotun/vitest-cucumber"`', () => {
  type Cart = { parameters: unknown; items?: unknown[] };
  const oneStep = (step: string) =>
    gherkinOf(`Feature: A\n  Scenario: one\n    Given ${step}\n`);

  test("a step: the World, the expression's arguments, then `{ dataTable, docString }`, each `undefined` without one; no `this`", async () => {
    const seen: unknown[] = [];
    const worlds: unknown[] = [];
    const code = function (
      this: unknown,
      world: Cart,
      count: number,
      {
        dataTable,
        docString,
      }: { dataTable?: DataTable; docString?: DocString },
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
      const { query } = await runner.runScenario(...scenario(feature));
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

  test("`{ dataTable, docString }`'s keys in the step's own order, the missing ones after", async () => {
    const keys: string[][] = [];
    const runner = runnerOf([
      lotun("Given", "a step", (_world: Cart, data: object) => {
        keys.push(Object.keys(data));
      }),
    ]);
    for (const argument of [
      '\n      """\n      text\n      """\n      | a |',
      '\n      | a |\n      """\n      text\n      """',
      '\n      """\n      text\n      """',
    ]) {
      await runner.runScenario(...scenario(oneStep(`a step${argument}`)));
    }
    expect(keys).toEqual([
      ["docString", "dataTable"],
      ["dataTable", "docString"],
      ["docString", "dataTable"],
    ]);
  });

  test("no arity check: fewer parameters, or more (`undefined`), both run", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("Given", "{int} items", (world: Cart) => void seen.push(world)),
      lotun(
        "When",
        "{int} more",
        (_world: Cart, count: number, data: unknown, extra: unknown) =>
          void seen.push(count, Object.values(data as object), extra),
      ),
    ]);
    const { query } = await runner.runScenario(
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    );
    expect(statusesOf(query)).toEqual(["2 items: PASSED", "3 more: PASSED"]);
    expect(seen.slice(1)).toEqual([3, [undefined, undefined], undefined]);
  });

  test("no callback form: a parameter more than it's given isn't cucumber's callback, a promise is awaited", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      // Cucumber would take `done` for its callback and wait for it.
      lotun(
        "Given",
        "{int} items",
        (_world: Cart, _count: number, _data: unknown, done: unknown) =>
          void seen.push(typeof done),
      ),
      lotun("When", "{int} more", async (_world: Cart, count: number) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        seen.push(count);
      }),
      lotun(
        "Before",
        (_world: Cart, _parameter: unknown, done: unknown) =>
          void seen.push(typeof done),
      ),
    ]);
    const { query } = await runner.runScenario(
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    );
    expect(statusesOf(query)).toEqual([
      "hook: PASSED",
      "2 items: PASSED",
      "3 more: PASSED",
    ]);
    expect(seen).toEqual(["undefined", "undefined", 3]);
  });

  test("a hook: the World, then its parameter", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("makeWorld", (): Cart => ({ parameters: undefined })),
      lotun("Before", (world: Cart) => void seen.push(["Before", world.items])),
      lotun(
        "Before",
        { tags: "@none" },
        (world: Cart) => void seen.push(world),
      ),
      lotun(
        "After",
        (world: Cart, { pickle }: { pickle: Pickle }) =>
          void seen.push(["After", world.items, pickle.name]),
      ),
      lotun(
        "BeforeStep",
        (world: Cart, { pickleStep }: { pickleStep: { text: string } }) =>
          void seen.push(["BeforeStep", world.items, pickleStep.text]),
      ),
      lotun(
        "AfterStep",
        (world: Cart, { result }: { result: { status: string } }) =>
          void seen.push(["AfterStep", world.items, result.status]),
      ),
      lotun("Given", "{int} items", (world: Cart, count: number) => {
        world.items = [count];
      }),
    ]);
    const { query } = await runner.runScenario(...scenario(oneStep("2 items")));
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
    const { query } = await runner.runScenario(...scenario(oneStep("2 items")));
    expect(statusesOf(query)).toEqual(["2 items: PASSED"]);
    expect(seen).toEqual([
      // Cucumber's callback last, as cucumber passes it (the code's length decides if it's used).
      ["wrapper", {}, [2, expect.any(Function)]],
      ["step", 2],
    ]);
  });

  test("a test run hook: the run's context first, no `this`, no callback", async () => {
    const seen: unknown[] = [];
    type Context = { parameters: unknown; db: string };
    const runner = runnerOf(
      [
        lotun("makeContext", ({ parameters }: { parameters: unknown }) => ({
          parameters,
          db: "down",
        })),
        lotun("BeforeAll", function (this: unknown, context: Context) {
          seen.push(["BeforeAll", context.db, this]);
          context.db = "up";
        }),
        lotun("AfterAll", (context: Context, done: unknown) => {
          seen.push(["AfterAll", context.db, typeof done]);
        }),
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
      lotun("BeforeAll", (context: unknown) => void seen.push(context)),
      lotun("AfterAll", (context: unknown) => void seen.push(context)),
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
          world: { prefix: string },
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
        (_world: unknown, tagged: string, plain: string) =>
          void seen.push(tagged, plain),
      ),
    ]);
    const { query } = await runner.runScenario(
      ...scenario(oneStep("#a and !b")),
    );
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
        function (this: unknown, world: Cart, count: number) {
          seen.push(this, typeof world, count);
        },
      ),
    ]);
    const { query } = await runner.runScenario(
      ...scenario(
        gherkinOf(
          "Feature: A\n  Scenario: one\n    Given 2 items\n    When 3 more\n",
        ),
      ),
    );
    expect(statusesOf(query)).toEqual(["2 items: PASSED", "3 more: PASSED"]);
    expect(seen).toEqual([2, undefined, "object", 3]);
  });
});

describe("the run's context (a `makeContext` call's function: the plugin's `defineSupport`)", () => {
  const feature = gherkinOf("Feature: A\n  Scenario: one\n    Given a step\n");

  test("made once, as the run first needs it: given a copy of the world parameters, awaited", async () => {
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
        lotun("makeWorld", (context: unknown) => ({ context })),
        lotun("BeforeAll", (context: unknown) => void seen.push(context)),
        lotun("Given", "a step", (world: { context: unknown }) => {
          seen.push(world.context);
        }),
        lotun("AfterAll", (context: unknown) => void seen.push(context)),
      ],
      { worldParameters: parameters },
    );
    expect((await runner.beforeAll()).success).toBe(true);
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
    expect((await runner.afterAll()).success).toBe(true);
    expect(made).toEqual([{ parameters }]);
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
          (context: { db?: string }) => void seen.push(context),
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
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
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
      lotun("makeWorld", (context: unknown) => ({ context })),
      lotun("Given", "a step", (world: { context: unknown }) => {
        expect(world.context).toBe("the context");
      }),
    ]);
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
  });

  test("one that fails: BeforeAll fails with its error, no test run hook runs, a scenario's World can't be made", async () => {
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
    expect(beforeAll.query.testRunFailures()).toEqual([failure]);
    const run = await runner.runScenario(...scenario(feature));
    expect(run.success).toBe(false);
    expect(run.query.testRunFailures()).toEqual([failure]);
    // Its failure shown once: AfterAll has nothing to clean up.
    const afterAll = await runner.afterAll();
    expect(afterAll.success).toBe(true);
    expect(afterAll.query.envelopes()).toEqual([]);
    expect(ran).toEqual([]);
  });

  test("one that fails as AfterAll first needs it: AfterAll fails with its error", async () => {
    const failure = new Error("no database");
    const afterAll = await runnerOf([
      lotun("makeContext", () => {
        throw failure;
      }),
    ]).afterAll();
    expect(afterAll.success).toBe(false);
    expect(afterAll.query.testRunFailures()).toEqual([failure]);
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
    expect((await runner.runScenario(...scenario(feature))).success).toBe(true);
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
        lotun("makeWorld", async (context: unknown) => {
          options.push(context);
          await new Promise((resolve) => setTimeout(resolve, 1));
          return { items: [] as number[] };
        }),
        lotun("Before", (world: unknown) => void worlds.push(world)),
        lotun(
          "Given",
          "{int} items",
          (world: { items: number[] }, count: number) =>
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
      const { query } = await runner.runScenario(...scenario(feature));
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
    ]).runScenario(...scenario(feature));
    expect(run.success).toBe(false);
    expect(run.query.testRunFailures()).toEqual([failure]);
  });
});

describe("an abort (`runScenario`'s `signal`)", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When a slow step
    Then a later step
`);
  /** A hook parameter's error, as the order shows it. */
  const shown = (error: unknown, reason: unknown) =>
    error === reason ? "the reason" : String(error);

  test("a step running: it fails at once with the reason, its code left running; later steps skipped, AfterStep and After hooks run (never aborted)", async () => {
    const order: string[] = [];
    const reason = new Error("aborted");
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
        }) =>
          void order.push(
            `AfterStep ${pickleStep.text} ${shown(error, reason)}`,
          ),
      ),
      // Async, after the abort: it still runs to its end.
      call("After", async ({ error }: { error?: unknown }) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push(`After ${shown(error, reason)}`);
      }),
      call("Given", "a step", () => void order.push("step")),
      call("When", "a slow step", () => {
        order.push("slow step");
        setTimeout(() => {
          controller.abort(reason);
        }, 1);
        return new Promise(() => {});
      }),
      call("Then", "a later step", () => void order.push("never")),
    ]);
    const run = await runner.runScenario(...scenario(feature), {
      signal: controller.signal,
    });
    expect(order).toEqual([
      "BeforeStep a step",
      "step",
      "AfterStep a step undefined",
      "BeforeStep a slow step",
      "slow step",
      "AfterStep a slow step the reason",
      "After the reason",
    ]);
    expect(statusesOf(run.query)).toEqual([
      "a step: PASSED",
      "a slow step: FAILED",
      "a later step: SKIPPED",
      "hook: PASSED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.failures).toEqual([reason]);
    expect(run.success).toBe(false);
  });

  test("aborted before: no code runs but what cleans up (a Before hook fails with the reason, no transformer or step called), After hooks run", async () => {
    const order: string[] = [];
    const reason = new Error("aborted");
    const controller = new AbortController();
    controller.abort(reason);
    const runner = runnerOf([
      call("Before", () => void order.push("never: Before")),
      call("BeforeStep", () => void order.push("never: BeforeStep")),
      call(
        "After",
        ({ error }: { error?: unknown }) =>
          void order.push(`After ${shown(error, reason)}`),
      ),
      call("Given", "a step", () => void order.push("never: step")),
    ]);
    const run = await runner.runScenario(...scenario(feature), {
      signal: controller.signal,
    });
    // As after any Before hook's failure: the steps skipped, After gets no step's error.
    expect(order).toEqual(["After undefined"]);
    expect(statusesOf(run.query)).toEqual([
      "hook: FAILED",
      "a step: SKIPPED",
      "a slow step: UNDEFINED",
      "a later step: UNDEFINED",
      "hook: PASSED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.failures).toEqual([reason]);

    // No Before hook: the first step fails, its transformer not called either.
    const transforms: string[] = [];
    const stepsOnly = runnerOf([
      call("defineParameterType", {
        name: "thing",
        regexp: /a/,
        transformer: () => void transforms.push("never"),
      }),
      call("Given", "{thing} step", () => void order.push("never: step")),
    ]);
    const stepRun = await stepsOnly.runScenario(...scenario(feature), {
      signal: controller.signal,
    });
    expect(statusesOf(stepRun.query)[0]).toBe("a step: FAILED");
    expect(transforms).toEqual([]);
  });

  test("aborted as a step's arguments are made (in a parameter type's transformer): the step fails with the reason, its code not called", async () => {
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
    const run = await runner.runScenario(...scenario(feature), {
      signal: controller.signal,
    });
    expect(order).toEqual(["transformer"]);
    expect(statusesOf(run.query)[0]).toBe("a step: FAILED");
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.failures).toEqual([reason]);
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
    ).runScenario(...scenario(feature), { signal });
    expect(statusesOf(timedOut.query)[0]).toBe("a step: FAILED");
    expect([listening, aborts]).toEqual([0, 0]);
    const aborted = runnerOf(
      [call("Given", "a step", pending)],
      {},
      {
        uncaught,
      },
    ).runScenario(...scenario(feature), { signal });
    setTimeout(() => {
      controller.abort(new Error("aborted"));
    }, 1);
    expect(statusesOf((await aborted).query)[0]).toBe("a step: FAILED");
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
    ).runScenario(...scenario(feature));
    expect(statusesOf(run.query)).toEqual([
      "a step: FAILED",
      "a slow step: SKIPPED",
      "a later step: SKIPPED",
    ]);
    const failed = run.query
      .results()
      .find(({ result }) => result.status === "FAILED");
    expect(failed?.failures).toEqual([thrown]);
  });

  test("aborted by a step's own synchronous part: it fails all the same", async () => {
    const controller = new AbortController();
    const reason = new Error("aborted");
    const run = await runnerOf([
      call("Given", "a step", () => {
        controller.abort(reason);
        return new Promise(() => {});
      }),
    ]).runScenario(...scenario(feature), { signal: controller.signal });
    expect(statusesOf(run.query)[0]).toBe("a step: FAILED");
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
  await runner.runScenario(...scenario(feature));
  expect(order).toEqual(["BeforeStep", "step", "AfterStep 2", "AfterStep 1"]);

  const failing = runnerOf([
    call("BeforeStep", () => {
      throw new Error("no");
    }),
    call("Given", "a step", () => void order.push("not run")),
  ]);
  const run = await failing.runScenario(...scenario(feature));
  expect(statusesOf(run.query)).toEqual(["a step: FAILED"]);
  expect(order).not.toContain("not run");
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
  expect(afterAll.query.results().map(({ failures }) => failures)).toEqual([
    [],
    [failure],
  ]);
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

  test("cucumber's preset's settings take them; `beforeAll` and `afterAll` run the hooks their predicate takes (each one's name and target, cucumber's default the worker), every one without", async () => {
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
    await coordinator.beforeAll((taken) => {
      seen.push(taken);
      return taken.on === "COORDINATOR";
    });
    await coordinator.afterAll(({ on }) => on === "COORDINATOR");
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
    await worker.beforeAll(({ on }) => on === "WORKER");
    await worker.afterAll(({ name }) => name !== "third");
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

describe("the definition running (`currentDefinition`)", () => {
  /** What `currentDefinition` gives, as a test reads it: its kind, a step's text too. */
  const describing = (runtime: Runtime | undefined) => {
    const now = runtime?.currentDefinition();
    return now && (now.kind === "Step" ? `Step ${now.text}` : now.kind);
  };

  test("each kind while its code runs, as its around is told it; none before, between and after", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
    const seen: unknown[] = [];
    // Called once the runtime is made: its code runs only in its runs.
    const record = () => {
      seen.push(describing(runtime));
    };
    const runtime = runnerOf([
      lotun("BeforeAll", record),
      lotun("AfterAll", record),
      lotun("Before", record),
      lotun("After", record),
      lotun("BeforeStep", record),
      lotun("AfterStep", record),
      lotun("Given", "a step", record),
    ]);
    record();
    await runtime.beforeAll();
    record();
    const run = await runtime.runScenario(...scenario(feature));
    record();
    await runtime.afterAll();
    record();
    expect(run.success).toBe(true);
    expect(seen).toEqual([
      undefined,
      "BeforeAll",
      undefined,
      "Before",
      "BeforeStep",
      "Step Given a step",
      "AfterStep",
      "After",
      undefined,
      "AfterAll",
      undefined,
    ]);
  });

  test("a definition aborted is still running as the abort is heard, none once its failure is read; a definition's place and pickle step as its around's", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step that never ends
`);
    const controller = new AbortController();
    const runtime = runnerOf([
      lotun("Given", "a step that never ends", () => {
        setTimeout(() => {
          controller.abort(new Error("Vitest's timeout"));
        }, 10);
        return new Promise(() => undefined);
      }),
    ]);
    let heard: CurrentDefinition | undefined;
    controller.signal.addEventListener("abort", () => {
      heard = runtime.currentDefinition();
    });
    const run = await runtime.runScenario(...scenario(feature), {
      signal: controller.signal,
    });
    expect(run.success).toBe(false);
    expect(heard).toMatchObject({
      kind: "Step",
      text: "Given a step that never ends",
      pickleStep: { text: "a step that never ends" },
      stepDefinition: { sourceReference: { uri: at.uri } },
    });
    expect(runtime.currentDefinition()).toBeUndefined();
  });

  test("a settings maker while it runs: its kind and its settings call's place; none once it's made", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
    const seen: unknown[] = [];
    const runtime = runnerOf([
      lotun("makeContext", () => {
        seen.push(runtime.currentDefinition());
        return {};
      }),
      lotun("makeWorld", async () => {
        await Promise.resolve();
        seen.push(runtime.currentDefinition());
        return {};
      }),
      lotun("Given", "a step", () => undefined),
    ]);
    await runtime.beforeAll();
    seen.push(runtime.currentDefinition());
    const run = await runtime.runScenario(...scenario(feature));
    expect(run.success).toBe(true);
    const place = { uri: at.uri, location: { line: at.line } };
    expect(seen).toEqual([
      { kind: "Context", sourceReference: place },
      undefined,
      { kind: "World", sourceReference: place },
    ]);
    expect(runtime.currentDefinition()).toBeUndefined();
  });

  test("a maker of the run's settings' own (a preset's, a host's) has no place", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
    const seen: unknown[] = [];
    const runtime: Runtime = createRuntime({
      calls: [lotun("Given", "a step", () => undefined)],
      settings: {
        ...pluginSettings(),
        makeContext: () => {
          seen.push(runtime.currentDefinition());
          return {};
        },
        makeWorld: () => {
          seen.push(runtime.currentDefinition());
          return {};
        },
      },
    });
    await runtime.runScenario(...scenario(feature));
    expect(seen).toEqual([{ kind: "Context" }, { kind: "World" }]);
  });

  test("a step's parameter types' transformers: the first not settled yet, its name, text, place and step; the step again before its code", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a red small ball
`);
    const seen: unknown[] = [];
    const { promise: colorWaits, resolve: release } =
      Promise.withResolvers<undefined>();
    const runtime = runnerOf([
      lotun("defineParameterType", {
        name: "color",
        regexp: /red|blue/,
        transformer: async (_world: unknown, text: string) => {
          await colorWaits;
          return text;
        },
      }),
      lotun("defineParameterType", {
        name: "size",
        regexp: /small|big/,
        transformer: (_world: unknown, text: string) => {
          seen.push(runtime.currentDefinition());
          return text;
        },
      }),
      lotun("Given", "a {color} {size} ball", () => {
        seen.push(runtime.currentDefinition());
      }),
    ]);
    const running = runtime.runScenario(...scenario(feature));
    await vi.waitFor(() => {
      expect(runtime.currentDefinition()?.kind).toBe("ParameterType");
    });
    const step = expect.objectContaining({
      kind: "Step",
      text: "Given a red small ball",
    });
    const place = { uri: at.uri, location: { line: at.line } };
    // The size settled at once: the color's waited for.
    expect(runtime.currentDefinition()).toEqual({
      kind: "ParameterType",
      name: "color",
      text: "red",
      sourceReference: place,
      step,
    });
    release(undefined);
    const run = await running;
    expect(run.success).toBe(true);
    expect(seen).toEqual([
      {
        kind: "ParameterType",
        name: "size",
        text: "small",
        sourceReference: place,
        step,
      },
      step,
    ]);
    expect(runtime.currentDefinition()).toBeUndefined();
  });

  test("a host's own parameter type has no place; a transformer settling after its step failed changes nothing", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given 2x and 3
`);
    const { promise: slotWaits, resolve: release } =
      Promise.withResolvers<undefined>();
    const runtime = runnerOf(
      [
        lotun("defineParameterType", {
          name: "failing",
          regexp: /3/,
          transformer: () => {
            throw new Error("can't");
          },
        }),
        lotun("Given", "{slot} and {failing}", () => undefined),
      ],
      {},
      {
        parameterTypes: [
          {
            name: "slot",
            regexp: /\d+x/,
            transformer: async (text: string) => {
              await slotWaits;
              return text;
            },
            useForSnippets: false,
            preferForRegexpMatch: false,
          },
        ],
      },
    );
    let heard: CurrentDefinition | undefined;
    const run = await runtime.runScenario(...scenario(feature), {
      aroundStep: async (_info, runStep) => {
        // The failing transformer threw as it was called: the slot's still waits.
        await runStep().catch(() => undefined);
        heard = runtime.currentDefinition();
      },
    });
    expect(run.success).toBe(false);
    // Its step's code never ran: the step is what runs until its outcome settles.
    expect(heard).toMatchObject({ kind: "Step" });
    release(undefined);
    await slotWaits;
    await Promise.resolve();
    expect(runtime.currentDefinition()).toBeUndefined();
  });

  test("a host's own parameter type, while it's waited for, has no place", async () => {
    const feature = gherkinOf(`Feature: A
  Scenario: one
    Given 2x
`);
    const { promise: slotWaits, resolve: release } =
      Promise.withResolvers<undefined>();
    const runtime = runnerOf(
      [lotun("Given", "{slot}", () => undefined)],
      {},
      {
        parameterTypes: [
          {
            name: "slot",
            regexp: /\d+x/,
            transformer: async (text: string) => {
              await slotWaits;
              return text;
            },
            useForSnippets: false,
            preferForRegexpMatch: false,
          },
        ],
      },
    );
    const running = runtime.runScenario(...scenario(feature));
    await vi.waitFor(() => {
      expect(runtime.currentDefinition()?.kind).toBe("ParameterType");
    });
    expect(runtime.currentDefinition()).not.toHaveProperty("sourceReference");
    expect(runtime.currentDefinition()).toMatchObject({
      name: "slot",
      text: "2x",
    });
    release(undefined);
    expect((await running).success).toBe(true);
  });
});

describe("the host's arounds: each run's code inside the host's own", () => {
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
    await runtime.beforeAll({ aroundRunHook: runHook });
    const run = await runtime.runScenario(...scenario(feature), {
      aroundStep: recording(seen, (info) => ({
        kind: info.kind,
        text: info.text,
        keyword: info.keyword,
        pickleStep: info.pickleStep.text,
        pickle: info.pickle.name,
        pattern: info.stepDefinition.pattern.source,
        ids: [info.testStepId, info.testCaseStartedId].every(
          (id) => typeof id === "string" && id !== "",
        ),
      })),
      aroundCaseHook: recording(seen, ({ kind, hook, pickle }) => ({
        kind,
        name: hook.name,
        pickle: pickle.name,
      })),
      aroundStepHook: recording(
        seen,
        ({ kind, tagExpression, sourceReference, pickleStep }) => ({
          kind,
          tagExpression,
          sourceReference,
          pickleStep: pickleStep.text,
        }),
      ),
    });
    await runtime.afterAll({ aroundRunHook: runHook });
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
    const run = await runtime.runScenario(...scenario(feature), {
      aroundStep: async (_info, run) => {
        await run().catch(() => undefined);
      },
      aroundCaseHook: async (_info, run) => {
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
        .map(({ result, failures }) => [result.message, failures]),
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
    const aroundStep = recording(seen, ({ text }: { text: string }) => text);
    await runtime.runScenario(...scenario(feature, 0), { aroundStep });
    await runtime.runScenario(...scenario(feature, 1), { aroundStep });
    expect(seen).toEqual(["Given a failing step"]);
  });

  test("`beforeAll` and `afterAll` take a predicate, the options, or both; a run hook's around failing while its code passed fails the run", async () => {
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
        await runtime.beforeAll(({ name }) => name === "second", {
          aroundRunHook: around,
        })
      ).success,
    ).toBe(true);
    expect((await runtime.afterAll({ aroundRunHook: around })).success).toBe(
      true,
    );
    expect(order).toEqual([
      "around second",
      "second",
      "around fourth",
      "fourth",
      "around third",
      "third",
    ]);
    const error = new Error("the host's");
    const failed = await runtime.beforeAll(({ name }) => name === "first", {
      aroundRunHook: async (_hook, run) => {
        await run();
        throw error;
      },
    });
    expect(failed.success).toBe(false);
    expect(failed.query.results().map(({ failures }) => failures)).toEqual([
      [error],
    ]);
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
      lotun("BeforeAll", (context: unknown) => void seen.push(context)),
      lotun("Given", "a step", (world: unknown) => void seen.push(world)),
    ],
  });
  expect((await runtime.beforeAll()).success).toBe(true);
  const run = await runtime.runScenario(...scenario(feature));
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
  const [, pickle] = scenario(feature);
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
  await runtime.runScenario(...scenario(feature));
  expect(asked).toEqual([]);
  expect(runtime.parallelCanAssign(pickle, [])).toBe(true);
  expect(runtime.parallelCanAssign(pickle, [pickle])).toBe(false);
  expect(asked).toEqual([[], [pickle]]);
});

test("`parallelCanAssign`: the function's answer read as cucumber's coordinator reads it (truthy: yes; `undefined` no), always a boolean", () => {
  const [, pickle] = scenario(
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
    await runtime.runScenario(...scenario(feature));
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
    await runtime.runScenario(...scenario(feature));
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
          throw runtimeUserError("no run hooks in this host");
        },
      },
    }));
    await createRuntime({
      calls: [
        lotun("makeWorld", () => world),
        lotun("Given", "a step", (first: unknown) => void seen.push(first)),
      ],
      conventions,
    }).runScenario(...scenario(feature));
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
        defaultTimeouts: (method, args) => {
          own.parseArguments.defaultTimeouts(method, args);
          return { defaultTimeouts: { test: -1, hook: -1 } };
        },
      },
    }));
    const run = await createRuntime({
      calls: [call("setDefaultTimeout", 5), call("Given", "a step", slow)],
      conventions,
    }).runScenario(...scenario(feature));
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
        lotun("Given", "a", (first: unknown) => void seen.push(first)),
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
    }).runScenario(...scenario(feature));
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
    const run = await runtime.runScenario(...scenario(feature));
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
    }).runScenario(...scenario(feature));
    // The plugin's: the World first, `{ dataTable, docString }` last.
    expect(seen).toEqual([
      [world, { dataTable: undefined, docString: undefined }],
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
      const run = await runtime.runScenario(...scenario(settingsFeature));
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
        }).runScenario(...scenario(settingsFeature));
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
      await runtime.runScenario(...scenario(settingsFeature));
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
      }).runScenario(...scenario(settingsFeature));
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
      expect(runtimeErrorKind(noConvention)).toBe("internal");
      expect((noConvention as Error).message).toBe(`no convention "${name}"`);
    }
  });
});
