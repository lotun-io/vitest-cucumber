import { IdGenerator, type Pickle } from "@cucumber/messages";
import { describe, expect, test } from "vitest";
import { gherkinOf as gherkinAt } from "../../__tests__/gherkinOf.ts";
import { DataTable } from "../../cucumber/dataTable.ts";
import { variableScope } from "../../environment/scope.ts";
import type { Query } from "../../types/query.ts";
import type { FeatureGherkin, RunOptions } from "../../types/run.ts";
import type {
  Around,
  RuntimeEnvironment,
} from "../../types/runtimeEnvironment.ts";
import type { Code, SupportCall } from "../../types/supportCode.ts";
import { failuresOf } from "../failures.ts";
import { createRuntime, type RuntimeOptions } from "../runner.ts";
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
  environment: RuntimeEnvironment = {},
  more: Pick<RuntimeOptions, "dataTables" | "attachments"> = {},
) => {
  const newId = IdGenerator.incrementing();
  return createRuntime({
    workerId: "1",
    support: buildSupportCode(calls, { newId }),
    newId,
    options,
    environment,
    ...more,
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

test("`attachments: false`: the World's attach/log/link make nothing, nothing checked; a stream's promise resolved, its callback called later, the stream unread", async () => {
  const events: string[] = [];
  let read = false;
  const stream = {
    async *[Symbol.asyncIterator]() {
      read = true;
      yield "x";
    },
  };
  const runner = runnerOf(
    [
      call(
        "Given",
        "it attaches",
        async function (this: {
          log(text: string): unknown;
          link(url: string): unknown;
          attach(...args: unknown[]): unknown;
        }) {
          events.push(`log ${String(this.log("hello"))}`);
          events.push(`link ${String(this.link("https://example.com"))}`);
          // Cucumber's manager throws at both (no media type, not attachable data).
          events.push(`bytes ${String(this.attach(new Uint8Array([1])))}`);
          events.push(`number ${String(this.attach(1))}`);
          const promise = this.attach(stream, "text/plain");
          events.push(`stream ${String(promise instanceof Promise)}`);
          await promise;
          await new Promise<void>((resolve) => {
            events.push(
              `callback returns ${String(
                this.attach(stream, "text/plain", () => {
                  events.push("callback called");
                  resolve();
                }),
              )}`,
            );
          });
        },
      ),
    ],
    {},
    {},
    { attachments: false },
  );
  const run = await runner.runScenario(
    ...scenario(
      gherkinOf("Feature: A\n  Scenario: one\n    Given it attaches\n"),
    ),
  );
  expect(statusesOf(run.query)).toEqual(["it attaches: PASSED"]);
  expect(events).toEqual([
    "log undefined",
    "link undefined",
    "bytes undefined",
    "number undefined",
    "stream true",
    "callback returns undefined",
    "callback called",
  ]);
  expect(read).toBe(false);
  expect(run.query.attachments()).toEqual([]);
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
        await runnerOf(calls, {}, fast).runScenario(...scenario(feature))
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

test("a step's data table: its convention's class (`dataTables`), else the runtime's `DataTable`", async () => {
  class CucumberTable {
    readonly table: unknown;
    constructor(table: unknown) {
      this.table = table;
    }
  }
  const tables: unknown[] = [];
  const runner = runnerOf(
    [
      call("Given", "cucumber's", (table: unknown) => void tables.push(table)),
      lotun(
        "Given",
        "the plugin's",
        (_world: unknown, { dataTable }: { dataTable: unknown }) =>
          void tables.push(dataTable),
      ),
    ],
    {},
    {},
    { dataTables: { "@cucumber": CucumberTable } },
  );
  const { query } = await runner.runScenario(
    ...scenario(
      gherkinOf(
        "Feature: A\n  Scenario: one\n    Given cucumber's\n      | a |\n    Given the plugin's\n      | b |\n",
      ),
    ),
  );
  expect(statusesOf(query)).toEqual([
    "cucumber's: PASSED",
    "the plugin's: PASSED",
  ]);
  expect(tables[0]).toBeInstanceOf(CucumberTable);
  expect((tables[0] as CucumberTable).table).toMatchObject({
    rows: [{ cells: [{ value: "a" }] }],
  });
  expect(tables[1]).toBeInstanceOf(DataTable);
  expect((tables[1] as DataTable).raw()).toEqual([["b"]]);
});

describe('a call\'s `convention: "@lotun"`', () => {
  type Cart = { parameters: unknown; items?: unknown[] };
  const oneStep = (step: string) =>
    gherkinOf(`Feature: A\n  Scenario: one\n    Given ${step}\n`);

  test("a step: the World, the expression's arguments, then `{ dataTable, docString }`, each `undefined` without one; `this` the World too", async () => {
    const seen: unknown[] = [];
    const worlds: unknown[] = [];
    const code = function (
      this: Cart,
      world: Cart,
      count: number,
      { dataTable, docString }: { dataTable?: DataTable; docString?: string },
    ) {
      worlds.push(this, world);
      seen.push([world.parameters, count, dataTable?.raw(), docString]);
    };
    for (const feature of [
      oneStep("2 items\n      | a |"),
      oneStep('2 items\n      """\n      text\n      """'),
      oneStep('2 items\n      | a |\n      """\n      text\n      """'),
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
      );
      const { query } = await runner.runScenario(...scenario(feature));
      expect(statusesOf(query)).toEqual(["hook: PASSED", "2 items: PASSED"]);
    }
    expect(seen).toEqual([
      [{ currency: "EUR" }, 2, [["a"]], undefined],
      [{ currency: "EUR" }, 2, undefined, "text"],
      [{ currency: "EUR" }, 2, [["a"]], "text"],
      [{ currency: "EUR" }, 2, undefined, undefined],
    ]);
    // Per scenario: the Before hook's `this`, the step's `this` and its first argument.
    expect(worlds[0]).toBe(worlds[1]);
    expect(worlds[1]).toBe(worlds[2]);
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
      lotun("Before", (world: Cart) => void seen.push(["Before", world.items])),
      lotun("Before", "@none", (world: Cart) => void seen.push(world)),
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
    const runner = runnerOf([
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
    ]);
    const { query } = await runner.runScenario(...scenario(oneStep("2 items")));
    expect(statusesOf(query)).toEqual(["2 items: PASSED"]);
    expect(seen).toEqual([
      // Cucumber's callback last, as cucumber passes it (the code's length decides if it's used).
      ["wrapper", {}, [2, expect.any(Function)]],
      ["step", 2],
    ]);
  });

  test("a test run hook: its context first (and as `this`), no callback", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf(
      [
        lotun("BeforeAll", function (this: Cart, context: Cart) {
          seen.push(["BeforeAll", context.parameters, this === context]);
        }),
        lotun("AfterAll", (context: Cart, done: unknown) => {
          seen.push(["AfterAll", context.parameters, typeof done]);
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
      ["BeforeAll", { currency: "EUR" }, true],
      ["AfterAll, cucumber's", "function"],
      ["AfterAll", { currency: "EUR" }, "undefined"],
    ]);
  });

  test("a parameter type's transformer: the World first, then the match's groups (cucumber's: `this` alone)", async () => {
    const seen: unknown[] = [];
    const runner = runnerOf([
      lotun("world", () => ({ prefix: "#" })),
      lotun("defineParameterType", {
        name: "tagged",
        regexp: /#(\w+)/,
        transformer: (world: { prefix: string }, name: string) =>
          `${world.prefix}${name}`,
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
    expect(seen).toEqual(["#a", "#b"]);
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

describe("a `world` call's function (the plugin's `defineSupport`)", () => {
  const feature = gherkinOf(
    "Feature: A\n  Scenario: one\n    Given 2 items\n    Then it holds\n",
  );

  test("makes each scenario's World: given the world parameters alone (a copy), awaited, the same for its steps and hooks", async () => {
    const options: unknown[] = [];
    const worlds: unknown[] = [];
    const parameters = { currency: "EUR" };
    const runner = runnerOf(
      [
        lotun("world", async (given: { parameters: unknown }) => {
          options.push(given);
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
      { worldParameters: parameters },
    );
    for (let index = 0; index < 2; index++) {
      const { query } = await runner.runScenario(...scenario(feature));
      expect(statusesOf(query)).toEqual([
        "hook: PASSED",
        "2 items: PASSED",
        "it holds: PASSED",
      ]);
    }
    expect(options).toEqual([{ parameters }, { parameters }]);
    expect((options[0] as { parameters: unknown }).parameters).not.toBe(
      parameters,
    );
    expect(worlds[0]).toBe(worlds[1]);
    expect(worlds[2]).not.toBe(worlds[0]);
  });

  test("one that throws fails the scenario, as a World's constructor does", async () => {
    const failure = new Error("no World");
    const run = await runnerOf([
      lotun("world", () => {
        throw failure;
      }),
      lotun("Given", "{int} items", () => undefined),
    ]).runScenario(...scenario(feature));
    expect(run.success).toBe(false);
    expect(failuresOf(run.query.testRunFinished())).toEqual([failure]);
  });

  test("never with setWorldConstructor: the World's two makers, one error at both calls, the first first", () => {
    const Cart = class {
      items = [];
    };
    const onLine = (made: SupportCall, line: number): SupportCall => ({
      ...made,
      location: { ...at, line },
    });
    const twoMakers = (first: string, second: string) =>
      expect.objectContaining({
        message: "the World has two makers, keep one",
        at: [
          { place: `${at.uri}:3`, what: first },
          { place: `${at.uri}:7`, what: second },
        ],
      });
    expect(() =>
      buildSupportCode([
        onLine(
          lotun("world", () => ({})),
          3,
        ),
        onLine(call("setWorldConstructor", Cart), 7),
      ]),
    ).toThrow(twoMakers("world", "setWorldConstructor"));
    expect(() =>
      buildSupportCode([
        onLine(call("setWorldConstructor", Cart), 3),
        onLine(
          lotun("world", () => ({})),
          7,
        ),
      ]),
    ).toThrow(twoMakers("setWorldConstructor", "world"));
    // Two classes: cucumber's last wins.
    expect(() =>
      buildSupportCode([
        call("setWorldConstructor", Cart),
        call("setWorldConstructor", Cart),
      ]),
    ).not.toThrow();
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
    expect(failuresOf(failed?.result)).toEqual([reason]);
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
    expect(failuresOf(failed?.result)).toEqual([reason]);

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

test("the host's `aroundTestStep` and `aroundTestRunHook`: each step as the feature reads it, and BeforeAll, with its failure", async () => {
  const feature = gherkinOf(`Feature: A
  Scenario: one
    Given a step
    When a failing step
`);
  const failure = new Error("Step failed");
  const seen: { around: string; label: string; failure?: unknown }[] = [];
  const around =
    (name: string): Around =>
    async (label, run) => {
      const outcome = await run();
      seen.push({ around: name, label, failure: outcome.failure?.value });
      return outcome;
    };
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
      aroundTestStep: around("step"),
      aroundTestRunHook: around("hook"),
    },
  });
  await runner.beforeAll();
  await runner.runScenario(...scenario(feature));
  // A case hook (Before) isn't a step of its own.
  expect(seen).toEqual([
    { around: "hook", label: "BeforeAll", failure: undefined },
    { around: "step", label: "Given a step", failure: undefined },
    { around: "step", label: "When a failing step", failure },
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

describe("a hook's tags compiled by its call's convention (`buildSupportCode`'s `compileTags`)", () => {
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

  test("a `\"@lotun\"` hook's by the host's compiler, a cucumber hook's by cucumber's", async () => {
    const order: string[] = [];
    const runtime = createRuntime({
      support: buildSupportCode(
        [
          lotun(
            "Before",
            "@smoke && @slow",
            () => void order.push("lotun Before"),
          ),
          lotun("Before", "@smoke && @other", () => void order.push("never")),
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
        { compileTags: { "@lotun": allOf } },
      ),
    });
    await runtime.runScenario(...scenario(feature));
    expect(order).toEqual([
      "lotun Before",
      "cucumber Before",
      "lotun BeforeStep",
      "step",
    ]);
  });

  test("an expression the compiler refuses is the runtime's error, at its call, the compiler's reason on its own line", () => {
    const build = (method: string) =>
      buildSupportCode([lotun(method, "@a and @b", () => undefined)], {
        compileTags: { "@lotun": allOf },
      });
    expect(() => build("BeforeStep")).toThrow(
      "BeforeStep can't be defined\nnot this syntax: @a and @b",
    );
    expect(() => build("Before")).toThrow(
      "Before can't be defined\nnot this syntax: @a and @b",
    );
  });
});
