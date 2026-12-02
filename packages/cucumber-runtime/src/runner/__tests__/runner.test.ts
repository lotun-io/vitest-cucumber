import { IdGenerator, type Pickle } from "@cucumber/messages";
import { describe, expect, test } from "vitest";
import { gherkinOf as gherkinAt } from "../../__tests__/gherkinOf.ts";
import { variableScope } from "../../environment/scope.ts";
import type { Query } from "../../types/query.ts";
import type { FeatureGherkin, RunOptions } from "../../types/run.ts";
import type { RuntimeEnvironment } from "../../types/runtimeEnvironment.ts";
import type { Code, SupportCall } from "../../types/supportCode.ts";
import { failuresOf } from "../failures.ts";
import { createRuntime } from "../runner.ts";
import { buildSupportCode } from "../supportCode.ts";

const uri = "features/a.feature";

const gherkinOf = (source: string): FeatureGherkin => gherkinAt(source, uri);

const at = { uri: "features/steps.ts", line: 1, column: 1 };
const call = (method: string, ...args: unknown[]): SupportCall => ({
  method,
  args,
  location: at,
});
/** A call whose code takes the World (a test run hook's context) as its first argument too. */
const lotun = (method: string, ...args: unknown[]): SupportCall => ({
  ...call(method, ...args),
  convention: "@lotun",
});

const runnerOf = (
  calls: SupportCall[],
  options: Partial<RunOptions> = {},
  wrapper?: (code: Code, o: unknown) => Code,
  environment: RuntimeEnvironment = {},
) => {
  const newId = IdGenerator.incrementing();
  return createRuntime({
    workerId: "1",
    support: buildSupportCode(calls, { newId, wrapper }),
    newId,
    options,
    environment,
  });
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
    // As cucumber's: an After hook's `error` is the last step's, here a skipped one's (none).
    expect(order).toEqual(["Before", "step", "After FAILED no error"]);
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
    expect(failuresOf(failed?.result)).toEqual([failure]);
    expect(failed?.result.exception).toMatchObject({
      type: "Error",
      message: "it failed",
    });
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
    expect(failuresOf(failed?.result)).toEqual([noPrototype]);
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
      call("setWorldConstructor", TestWorld),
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
    undefined,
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
    expect(failuresOf(failed?.result)).toEqual([thrown]);
  },
);

test("the World's attach/log/link: attachments of the running step", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given it attaches
`);
  const runner = runnerOf([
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
  ]);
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

describe("user code", () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  const resultOf = async (calls: SupportCall[]) =>
    (await runnerOf(calls).runScenario(...scenario(feature))).query.results()[0]
      ?.result;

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

  test("the platform's default timeout (Vitest's), unless a definition has its own", async () => {
    const slow = () => new Promise((resolve) => setTimeout(resolve, 50));
    const fast = { defaultTimeouts: { test: 5, hook: 5 } };
    const resultWith = async (calls: SupportCall[]) =>
      (
        await runnerOf(calls, {}, undefined, fast).runScenario(
          ...scenario(feature),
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

describe('the World as a first argument too (a call\'s `convention: "@lotun"`)', () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given 2 items
      | a |
`);
  type Cart = { parameters: unknown; items?: unknown[] };

  test("a step: the World, then cucumber's arguments, then its callback; `this`-less, the same World as a `function`'s", async () => {
    const seen: unknown[] = [];
    const worlds: unknown[] = [];
    for (const code of [
      (world: Cart, count: number, table: { raw(): unknown }) => {
        worlds.push(world);
        seen.push([world.parameters, count, table.raw()]);
      },
      async (world: Cart, count: number) => {
        await Promise.resolve();
        seen.push([world.parameters, count]);
      },
      (world: Cart, count: number, table: unknown, done: () => void) => {
        seen.push([world.parameters, count, typeof done]);
        setTimeout(done, 1);
      },
    ]) {
      const runner = runnerOf(
        [
          call("Before", function (this: Cart) {
            worlds.push(this);
          }),
          // The second one takes no table: a step without one.
          lotun("Given", "{int} items", code),
        ],
        { worldParameters: { currency: "EUR" } },
      );
      const { query } = await runner.runScenario(
        ...scenario(
          code.length === 2
            ? gherkinOf("Feature: A\n  Scenario: one\n    Given 2 items\n")
            : feature,
        ),
      );
      expect(statusesOf(query)).toEqual(["hook: PASSED", "2 items: PASSED"]);
    }
    expect(seen).toEqual([
      [{ currency: "EUR" }, 2, [["a"]]],
      [{ currency: "EUR" }, 2],
      [{ currency: "EUR" }, 2, "function"],
    ]);
    expect(worlds[0]).toBe(worlds[1]);
  });

  test("a hook: the World, then its parameter, then its callback", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("Before", (world: Cart) => void seen.push(["Before", world.items])),
      lotun("Before", "@none", (world: Cart) => void seen.push(world)),
      lotun(
        "After",
        (
          world: Cart,
          { pickle }: { pickle: Pickle },
          done: (error?: unknown) => void,
        ) => {
          seen.push(["After", world.items, pickle.name]);
          done();
        },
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
    const { query } = await runner.runScenario(
      ...scenario(
        gherkinOf("Feature: A\n  Scenario: one\n    Given 2 items\n"),
      ),
    );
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

  test("its arity counts the World; a definition function wrapper gets it too", async () => {
    const resultOf = async (
      calls: SupportCall[],
      wrapper?: (code: Code, o: unknown) => Code,
    ) =>
      (
        await runnerOf(calls, {}, wrapper).runScenario(
          ...scenario(
            gherkinOf("Feature: A\n  Scenario: one\n    Given 2 items\n"),
          ),
        )
      ).query.results()[0]?.result;
    expect(
      (await resultOf([lotun("Given", "{int} items", (world: Cart) => world)]))
        ?.message,
    ).toBe(
      "Error: function has 1 arguments, should have 2 (if synchronous or returning a promise) or 3 (if accepting a callback), the world counted",
    );
    expect(
      (
        await resultOf([
          call("Given", "{int} items", (count: number) => count),
          lotun(
            "Before",
            (world: Cart, a: unknown, b: unknown, c: unknown) =>
              void [world, a, b, c],
          ),
        ])
      )?.message,
    ).toBe(
      "Error: function has 4 arguments, should have 1 or 2 (if synchronous or returning a promise) or 3 (if accepting a callback), the world counted",
    );
    const seen: unknown[] = [];
    expect(
      (
        await resultOf(
          [
            lotun("Given", "{int} items", (world: Cart, count: number) => {
              seen.push([world.parameters, count]);
            }),
          ],
          (code) =>
            function (this: unknown, ...args: unknown[]) {
              seen.push(args.length);
              return code.apply(this, args);
            },
        )
      )?.status,
    ).toBe("PASSED");
    // The World, the step's argument and, as every call's last one, cucumber's callback.
    expect(seen).toEqual([3, [{}, 2]]);
  });

  test("a test run hook: its context (`context`), then its callback", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        lotun(
          "BeforeAll",
          (context: Cart) => void seen.push(["BeforeAll", context.parameters]),
        ),
        lotun("AfterAll", (context: Cart, done: () => void) => {
          seen.push(["AfterAll", context.parameters]);
          setTimeout(done, 1);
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
      ["BeforeAll", { currency: "EUR" }],
      ["AfterAll, cucumber's", "function"],
      ["AfterAll", { currency: "EUR" }],
    ]);
  });

  test("the call's convention decides, not the code: a `world` parameter with cucumber's is its first argument; a `function` with `@lotun` gets the World first and as `this`", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      // Cucumber's convention (the default): its first parameter is the step's argument, its name
      // nothing.
      call("Given", "{int} items", (world: unknown) => void seen.push(world)),
      lotun(
        "When",
        "{int} more",
        function (this: Cart, world: Cart, count: number) {
          seen.push(this === world, count);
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
    expect(seen).toEqual([2, true, 3]);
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

test("BeforeAll and AfterAll: the world parameters as `this.parameters`, AfterAll in reverse, a failure kept", async () => {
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
  );
  expect((await runner.beforeAll()).success).toBe(true);
  const afterAll = await runner.afterAll();
  expect(order).toEqual([{ url: "x" }, "AfterAll 2", "AfterAll 1"]);
  expect(afterAll.success).toBe(false);
  expect(
    afterAll.query.results().map(({ result }) => failuresOf(result)),
  ).toEqual([[], [failure]]);
});

test("the platform's `around`: each step as the feature reads it, and BeforeAll, with its failure", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When a failing step
`);
  const failure = new Error("Step failed");
  const seen: { label: string; failure?: unknown }[] = [];
  const newId = IdGenerator.incrementing();
  const runner = createRuntime({
    workerId: "1",
    support: buildSupportCode(
      [
        call("Before", () => undefined),
        call("BeforeAll", () => undefined),
        call("Given", "a step", () => undefined),
        call("When", "a failing step", () => {
          throw failure;
        }),
      ],
      { newId },
    ),
    newId,
    environment: {
      around: async (label, run) => {
        const outcome = await run();
        seen.push({ label, failure: outcome.failure?.value });
        return outcome;
      },
    },
  });
  await runner.beforeAll();
  await runner.runScenario(...scenario(feature));
  // A case hook (Before) isn't a step of its own.
  expect(seen).toEqual([
    { label: "BeforeAll", failure: undefined },
    { label: "Given a step", failure: undefined },
    { label: "When a failing step", failure },
  ]);
});

test("defaults: a runtime of its support code alone (cucumber's options, timeouts and World; random ids)", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
`);
  const seen: unknown[] = [];
  const runtime = createRuntime({
    support: buildSupportCode([
      call("Given", "a step", function (this: { parameters: unknown }) {
        seen.push(this.parameters);
      }),
    ]),
  });
  expect((await runtime.beforeAll()).success).toBe(true);
  const run = await runtime.runScenario(...scenario(feature));
  expect(run.success).toBe(true);
  expect(statusesOf(run.query)).toEqual(["a step: PASSED"]);
  // Cucumber's default world parameters.
  expect(seen).toEqual([{}]);
  expect((await runtime.afterAll()).success).toBe(true);
});
