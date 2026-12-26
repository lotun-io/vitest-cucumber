// What bounds a run's functions (`RunControl`): each one's own limit, else its kind's, else the
// scenario's time shared, code that ends past its limit, `stepsEnded`, `beforeDefinition`, `onTimeout`, each
// function's own signal, the time it has to end once it's told to stop, a scenario's cancel, the global hooks'; a scenario without steps; and what a failed hook skips (`SkipRemainingHooks`).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { gherkinOf } from "../../__tests__/gherkinOf.ts";
import { pluginSettings, presetConventions } from "../../__tests__/presets.ts";
import { createPreset } from "../../presets/presets.ts";
import type { CurrentDefinition } from "../../types/around.ts";
import type { Settings } from "../../types/convention.ts";
import type { Query } from "../../types/query.ts";
import type {
  BeforeDefinition,
  RunControl,
  ScenarioControl,
} from "../../types/run.ts";
import type { SupportCall } from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { createRuntime } from "../runner.ts";

const lotun = (method: string, ...args: unknown[]): SupportCall => ({
  method,
  args,
  convention: "@lotun/vitest-cucumber",
});
const cucumber = (method: string, ...args: unknown[]): SupportCall => ({
  method,
  args,
  convention: "@cucumber/cucumber",
});

const runtimeOf = (calls: SupportCall[], settings: Partial<Settings> = {}) =>
  createRuntime({
    calls,
    conventions: presetConventions(),
    settings: { ...pluginSettings(), ...settings },
  });

const feature = gherkinOf(
  "Feature: A\n  Scenario: one\n    Given a red step\n    When a blue step\n    Then a last step\n",
  "features/a.feature",
);
const [pickle] = feature.pickles as [(typeof feature.pickles)[0]];

/** Each result's status, in order (a hook's and a step's). */
const statusesOf = (query: Query) =>
  query.results().map(({ result }) => result.status);
/** Every failure of a run. */
const failuresOf = (query: Query) =>
  [
    ...query.results().flatMap(({ failures }) => failures),
    ...query.testRunFailures(),
  ].map(({ value }) => value);

// Vitest's fake clock, the runtime's too (the globals as it's made): time passes as told.
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const settled = <T>(running: Promise<T>) =>
  Promise.all([running, vi.runAllTimersAsync()]).then(([value]) => value);
const takes = (milliseconds: number) => () =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
/** Code that blocks for `milliseconds`: the clock moves on, no timer fires meanwhile. */
const blocks = (milliseconds: number) => () => {
  vi.setSystemTime(Date.now() + milliseconds);
  blocked += milliseconds;
};
let blocked = 0;
beforeEach(() => {
  blocked = 0;
});
/** The fake timers, their clock with what code blocked. */
const environment = () => {
  const { performance } = globalThis;
  return {
    timers: {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: (id: unknown) => {
        clearTimeout(id as number);
      },
      now: Date.now.bind(Date),
      performanceNow: () => performance.now() + blocked,
    },
  };
};

const scenario = (calls: SupportCall[], control?: ScenarioControl) =>
  settled(runtimeOf(calls).runScenario(feature.document, pickle, control));

/** The steps, each doing `code`'s. */
const steps = (code: () => unknown = () => undefined) => [
  lotun("Given", "a {word} step", code),
];

/** A timeout as a test reads it: its limit, its milliseconds, what ran. */
const timeoutOf = (error: unknown) => {
  if (!(error instanceof RuntimeError) || error.kind !== "timeout") {
    throw new Error("not a timeout", { cause: error });
  }
  const { limit, milliseconds, definition } = error.timeout;
  return [limit, milliseconds, definition.kind];
};

describe("limits", () => {
  test("each hook, maker and transformer its own limit, `hook` or `globalHook`, however many run; each one's timeout names it", async () => {
    const calls = (slow: string): SupportCall[] => {
      const code = (name: string) => (name === slow ? takes(200) : takes(80));
      return [
        lotun("makeContext", code("Context")),
        lotun("makeWorld", code("World")),
        lotun("BeforeAll", code("BeforeAll")),
        lotun("AfterAll", code("AfterAll")),
        lotun("Before", code("Before")),
        lotun("Before", takes(80)),
        lotun("After", code("After")),
        lotun("BeforeStep", code("BeforeStep")),
        lotun("AfterStep", code("AfterStep")),
        lotun("defineParameterType", {
          name: "color",
          regexp: /red|blue|last/,
          transformer: code("ParameterType"),
        }),
        lotun("Given", "a {color} step", () => undefined),
      ];
    };
    const failuresWith = async (slow: string) => {
      const runtime = runtimeOf(calls(slow));
      const control = {
        timeouts: { hook: 100, globalHook: 101 },
      };
      const runs = [
        await settled(runtime.beforeAll(control)),
        await settled(runtime.runScenario(feature.document, pickle, control)),
        await settled(runtime.afterAll(control)),
      ];
      return runs.flatMap(({ query }) => failuresOf(query));
    };
    expect(await failuresWith("none")).toEqual([]);
    for (const kind of [
      "World",
      "BeforeAll",
      "AfterAll",
      "Before",
      "After",
      "BeforeStep",
      "AfterStep",
      "ParameterType",
    ]) {
      const [failure, ...others] = await failuresWith(kind);
      expect(timeoutOf(failure)).toEqual([
        "hook",
        kind.endsWith("All") ? 101 : 100,
        kind,
      ]);
      expect(others).toEqual([]);
    }
    // The context's fails BeforeAll, then the scenario that can't run.
    expect((await failuresWith("Context")).map(timeoutOf)).toEqual([
      ["hook", 101, "Context"],
      ["hook", 101, "Context"],
    ]);
  });

  test("a hook's own timeout replaces the run's, longer or shorter; the host's limits replace the settings'", async () => {
    const own = async (timeout: number, control?: RunControl) => {
      const runtime = createRuntime({
        calls: [cucumber("Before", { timeout }, takes(50)), ...steps()],
        conventions: presetConventions(),
        settings: { ...pluginSettings(), timeouts: { hook: 10 } },
      });
      const { query } = await settled(
        runtime.runScenario(feature.document, pickle, control),
      );
      return failuresOf(query).map(timeoutOf);
    };
    expect(await own(100)).toEqual([]);
    expect(await own(-1)).toEqual([]);
    expect(await own(20)).toEqual([["hook", 20, "Before"]]);
    const slowHook = (control?: RunControl) =>
      settled(
        runtimeOf([lotun("Before", takes(50)), ...steps()], {
          timeouts: { hook: 10 },
        }).runScenario(feature.document, pickle, control),
      );
    expect((await slowHook()).success).toBe(false);
    expect((await slowHook({ timeouts: { hook: 100 } })).success).toBe(true);
    expect((await slowHook({ timeouts: { hook: undefined } })).success).toBe(
      true,
    );
  });

  test("every hook's, maker's and transformer's own `timeout` in the plugin's convention: longer or shorter than the run's, `0` none", async () => {
    const kinds: Record<
      string,
      (options: object, code: () => unknown) => SupportCall
    > = {
      Context: (options, code) => lotun("makeContext", options, code),
      World: (options, code) => lotun("makeWorld", options, code),
      ParameterType: (options, transformer) =>
        lotun("defineParameterType", {
          name: "color",
          regexp: /red|blue|last/,
          transformer,
          ...options,
        }),
    };
    for (const method of [
      "BeforeAll",
      "Before",
      "BeforeStep",
      "AfterStep",
      "After",
      "AfterAll",
    ]) {
      kinds[method] = (options, code) => lotun(method, options, code);
    }
    for (const [kind, call] of Object.entries(kinds)) {
      const own = async (timeout: number, extension: boolean) => {
        const made = call({ timeout }, takes(50));
        // A maker's, an extension's too.
        const maker = kind === "Context" || kind === "World";
        const runtime = runtimeOf([
          extension && maker ? { ...made, builder: {} } : made,
          lotun(
            "Given",
            `a {${kind === "ParameterType" ? "color" : "word"}} step`,
            () => undefined,
          ),
        ]);
        const control = { timeouts: { hook: 30, globalHook: 30 } };
        const { query } = await settled(runtime.beforeAll(control));
        const scenarioRun = await settled(
          runtime.runScenario(feature.document, pickle, control),
        );
        const afterAll = await settled(runtime.afterAll(control));
        return [query, scenarioRun.query, afterAll.query]
          .flatMap(failuresOf)
          .map(timeoutOf)[0];
      };
      for (const extension of [false, true]) {
        expect(await own(100, extension)).toBeUndefined();
        expect(await own(0, extension)).toBeUndefined();
        expect(await own(20, extension)).toEqual(["hook", 20, kind]);
      }
    }
  });

  test("a `timeout` that's a name: the convention's `timeoutOf` asked as each run needs it; what it refuses is that function's failure at its call; the preset knows none", async () => {
    let slowHook: number | undefined = 20;
    const plugin = presetConventions();
    const runtime = (
      conventions: typeof plugin,
      call: SupportCall = lotun("Before", { timeout: "slowHook" }, takes(50)),
    ) =>
      createRuntime({
        calls: [
          { ...call, stack: "Error\n    at features/hooks.ts:3:1" },
          ...steps(),
        ],
        conventions,
        settings: pluginSettings(),
      });
    const run = async (made: ReturnType<typeof runtime>) =>
      failuresOf(
        (await settled(made.runScenario(feature.document, pickle))).query,
      );
    const named = runtime({
      ...plugin,
      "@lotun/vitest-cucumber": {
        ...plugin["@lotun/vitest-cucumber"],
        timeoutOf: (name) => {
          if (slowHook === undefined) {
            throw new RuntimeError(`no tag "${name}"`, { kind: "user" });
          }
          return slowHook;
        },
      },
    });
    expect((await run(named)).map(timeoutOf)).toEqual([["hook", 20, "Before"]]);
    slowHook = 100;
    expect(await run(named)).toEqual([]);
    slowHook = undefined;
    const [refused] = await run(named);
    expect((refused as Error).stack).toBe(
      'Error: no tag "slowHook"\n    at features/hooks.ts:3:1',
    );
    const refusal =
      'the timeout "slowHook" can\'t be read (no tags here), give a number of milliseconds';
    for (const call of [
      lotun("After", { timeout: "slowHook" }, () => undefined),
      lotun("makeWorld", { timeout: "slowHook" }, () => undefined),
    ]) {
      expect(await run(runtime(plugin, call))).toEqual([
        expect.objectContaining({ message: refusal }),
      ]);
    }
  });

  test("a World maker's own timeout stays when a later call is ignored (`{}`)", async () => {
    const conventions = presetConventions();
    const { parseArguments, ...cucumbers } = conventions["@cucumber/cucumber"];
    const { query } = await settled(
      createRuntime({
        calls: [
          lotun("makeWorld", { timeout: 20 }, takes(50)),
          cucumber("setWorldConstructor", Object),
          ...steps(),
        ],
        conventions: {
          ...conventions,
          "@cucumber/cucumber": {
            ...cucumbers,
            parseArguments: { ...parseArguments, makeWorld: () => ({}) },
          },
        },
        settings: pluginSettings(),
      }).runScenario(feature.document, pickle),
    );
    expect(failuresOf(query).map(timeoutOf)).toEqual([["hook", 20, "World"]]);
  });

  test("the scenario's time: the steps' together, not their hooks' nor their arguments', which have a limit; the step that runs it out fails, the run goes on", async () => {
    const order: string[] = [];
    const calls = (step: number) => [
      lotun("Before", takes(300)),
      lotun("BeforeStep", takes(300)),
      lotun("AfterStep", async () => {
        await takes(300)();
        order.push("AfterStep");
      }),
      lotun("After", () => void order.push("After")),
      lotun("defineParameterType", {
        name: "color",
        regexp: /red|blue|last/,
        transformer: takes(300),
      }),
      lotun("Given", "a {color} step", takes(step)),
    ];
    const control = {
      timeouts: { hook: 1000, scenario: 100 },
    };
    expect((await scenario(calls(30), control)).success).toBe(true);
    order.length = 0;
    const { query } = await scenario(calls(40), control);
    // 40 + 40, then the 20 left; its error names all of it.
    expect(failuresOf(query).map(timeoutOf)).toEqual([
      ["scenario", 100, "Step"],
    ]);
    expect(statusesOf(query)).toEqual([
      "PASSED",
      "PASSED",
      "PASSED",
      "FAILED",
      "PASSED",
    ]);
    expect(order).toEqual(["AfterStep", "AfterStep", "AfterStep", "After"]);
  });

  test("a step's own timeout is its limit, in both conventions, longer or shorter than the scenario's time, and spends none of it; none of its own (`0`, cucumber's `-1`) shares it; the run's `step` is each step's", async () => {
    const budget = { timeouts: { scenario: 100 } };
    for (const [made, none] of [
      [lotun, 0],
      [cucumber, -1],
    ] as const) {
      const own = async (timeout: number, control: RunControl) => {
        const { query } = await scenario(
          [made("Given", /^a \w+ step$/, { timeout }, takes(50))],
          control,
        );
        return failuresOf(query).map(timeoutOf);
      };
      for (const control of [budget, {}]) {
        expect(await own(20, control)).toEqual([["step", 20, "Step"]]);
        // Three steps of 50 ms: more than the scenario's time.
        expect(await own(1000, control)).toEqual([]);
        expect(await own(none, control)).toEqual(
          control === budget ? [["scenario", 100, "Step"]] : [],
        );
      }
    }
    // The first and the last share the 100 ms, the slow one between them has its own.
    const withSlow = async (first: number, last: number) => {
      const { query } = await scenario(
        [
          lotun("Given", "a red step", takes(first)),
          lotun("When", "a blue step", { timeout: 1000 }, takes(500)),
          lotun("Then", "a last step", takes(last)),
        ],
        budget,
      );
      return failuresOf(query).map(timeoutOf);
    };
    expect(await withSlow(40, 40)).toEqual([]);
    expect(await withSlow(60, 60)).toEqual([["scenario", 100, "Step"]]);
    const withDefault = async (step: number) => {
      const { query } = await scenario(steps(takes(50)), {
        timeouts: { step, scenario: 100 },
      });
      return failuresOf(query).map(timeoutOf);
    };
    expect(await withDefault(20)).toEqual([["step", 20, "Step"]]);
    // 150 ms in all: past the scenario's time, which none of them shares.
    expect(await withDefault(60)).toEqual([]);
    expect(await withDefault(-1)).toEqual([["scenario", 100, "Step"]]);
  });

  test("hooks, World makers and transformers with no limit share the scenario's time with the steps; transformers that run together spend it once; the global hooks and the context never do", async () => {
    const calls = (step: number) => [
      lotun("makeContext", takes(500)),
      lotun("BeforeAll", takes(500)),
      lotun("AfterAll", takes(500)),
      lotun("makeWorld", takes(20)),
      lotun("Before", takes(20)),
      // Its own limit: none of the scenario's time.
      lotun("Before", { timeout: 1000 }, takes(500)),
      lotun("BeforeStep", takes(5)),
      lotun("AfterStep", takes(5)),
      lotun("defineParameterType", {
        name: "word2",
        regexp: /a|red|blue|last/,
        transformer: takes(10),
      }),
      lotun("Given", "{word2} {word2} step", takes(step)),
    ];
    const run = async (step: number) => {
      const runtime = runtimeOf(calls(step));
      const control = { timeouts: { scenario: 130 } };
      const runs = [
        await settled(runtime.beforeAll(control)),
        await settled(runtime.runScenario(feature.document, pickle, control)),
        await settled(runtime.afterAll(control)),
      ];
      return runs.flatMap(({ query }) => failuresOf(query)).map(timeoutOf);
    };
    // 20 + 20, then three times 5 + 10 + the step's + 5: 127 at 9 ms a step.
    expect(await run(9)).toEqual([]);
    expect(await run(30)).toEqual([["scenario", 130, "Step"]]);
  });

  test("the After hooks with no limit share a fresh one, however much the scenario's was spent; the AfterStep hooks too once it ran out", async () => {
    const run = async ({
      step,
      afterStep = 0,
      after,
    }: {
      step: number;
      afterStep?: number;
      after: number;
    }) => {
      const order: string[] = [];
      const cleans = (name: string, milliseconds: number) =>
        lotun(name, async () => {
          await takes(milliseconds)();
          order.push(name);
        });
      const { query } = await scenario(
        [
          cleans("AfterStep", afterStep),
          cleans("After", after),
          cleans("After", after),
          ...steps(takes(step)),
        ],
        { timeouts: { scenario: 100 } },
      );
      return { order, failures: failuresOf(query).map(timeoutOf) };
    };
    expect(await run({ step: 30, after: 45 })).toEqual({
      order: ["AfterStep", "AfterStep", "AfterStep", "After", "After"],
      failures: [],
    });
    expect((await run({ step: 30, after: 60 })).failures).toEqual([
      ["scenario", 100, "After"],
    ]);
    expect(await run({ step: 1000, afterStep: 20, after: 35 })).toEqual({
      order: ["AfterStep", "After", "After"],
      failures: [["scenario", 100, "Step"]],
    });
  });

  test("a Before hook that runs the scenario's time out: no step runs, the After hooks do", async () => {
    const order: string[] = [];
    const { query } = await scenario(
      [
        lotun("Before", takes(200)),
        lotun("After", async () => {
          await takes(50)();
          order.push("After");
        }),
        ...steps(() => void order.push("step")),
      ],
      { timeouts: { scenario: 100 } },
    );
    expect(failuresOf(query).map(timeoutOf)).toEqual([
      ["scenario", 100, "Before"],
    ]);
    expect(order).toEqual(["After"]);
  });

  test("code that ends past its limit without its timer having fired (it blocked) fails; its own error stays its failure; cucumber's `0` passes it", async () => {
    const own = new Error("its own");
    const failures = async (first: SupportCall, control: RunControl) => {
      const { query } = await settled(
        createRuntime({
          calls: [first, ...(first.method === "Given" ? [] : steps())],
          conventions: presetConventions(),
          settings: pluginSettings(),
          environment: environment(),
        }).runScenario(feature.document, pickle, control),
      );
      return failuresOf(query);
    };
    const control = { timeouts: { hook: 100, scenario: 100 } };
    const blockedHook = await failures(lotun("Before", blocks(150)), control);
    expect(blockedHook.map(timeoutOf)).toEqual([["hook", 100, "Before"]]);
    const awaited = await failures(
      lotun("Before", async () => {
        await Promise.resolve();
        blocks(150)();
      }),
      control,
    );
    expect(awaited.map(timeoutOf)).toEqual([["hook", 100, "Before"]]);
    const step = await failures(
      lotun("Given", "a {word} step", blocks(60)),
      control,
    );
    expect(step.map(timeoutOf)).toEqual([["scenario", 100, "Step"]]);
    expect(await failures(lotun("Before", blocks(50)), control)).toEqual([]);
    expect(
      await failures(
        lotun("Before", () => {
          blocks(150)();
          throw own;
        }),
        control,
      ),
    ).toEqual([own]);
    expect(
      await failures(cucumber("Before", { timeout: 0 }, blocks(50)), control),
    ).toEqual([]);
  });

  test("a limit longer than a timer takes doesn't fire at once", async () => {
    const run = await scenario(steps(takes(10)), {
      timeouts: { step: Number.POSITIVE_INFINITY, hook: 2 ** 40 },
    });
    expect(run.success).toBe(true);
  });
});

describe("`stepsEnded`", () => {
  test("told once, of the run without its After hooks, which wait for it, with a limit of their own (`afterHook`)", async () => {
    for (const code of [undefined, takes(80)]) {
      const order: string[] = [];
      const told: unknown[] = [];
      const run = await scenario(
        [
          lotun("Before", () => order.push("Before")),
          ...steps(() => {
            order.push("step");
          }),
          ...(code
            ? [
                lotun("After", async () => {
                  order.push("After");
                  await code();
                }),
              ]
            : []),
        ],
        {
          timeouts: { hook: 1000, afterHook: 50 },
          stepsEnded: async ({ success, query }) => {
            told.push([success, statusesOf(query)]);
            order.push("ended");
            await takes(5000)();
            order.push("on");
          },
        },
      );
      expect(told).toEqual([[true, ["PASSED", "PASSED", "PASSED", "PASSED"]]]);
      expect(order).toEqual([
        "Before",
        "step",
        "step",
        "step",
        "ended",
        "on",
        ...(code ? ["After"] : []),
      ]);
      expect(run.success).toBe(!code);
      expect(failuresOf(run.query).map(timeoutOf)).toEqual(
        code ? [["hook", 50, "After"]] : [],
      );
    }
  });

  test("a failed step, a World that failed: told as they are in the run", async () => {
    const boom = new Error("boom");
    const throws = () => {
      throw boom;
    };
    for (const calls of [steps(throws), [lotun("makeWorld", throws)]]) {
      const told: unknown[] = [];
      const run = await scenario([...steps(), ...calls].slice(-1), {
        stepsEnded: ({ success, query }) => {
          told.push([success, failuresOf(query)]);
        },
      });
      expect(told).toEqual([[false, [boom]]]);
      expect(failuresOf(run.query)).toEqual([boom]);
    }
  });
});

describe("`beforeDefinition`", () => {
  test("each function as it starts: what it is, its limit; without one, what's left of the scenario's time", async () => {
    const started: unknown[] = [];
    const record = ({
      definition,
      timeout,
    }: {
      definition: CurrentDefinition;
      timeout: number | undefined;
    }) => {
      started.push([
        definition.kind === "Step" ? definition.text : definition.kind,
        timeout,
      ]);
    };
    const runtime = runtimeOf([
      lotun("makeContext", () => ({})),
      lotun("makeWorld", () => ({})),
      lotun("BeforeAll", () => undefined),
      lotun("AfterAll", () => undefined),
      lotun("Before", () => undefined),
      cucumber("After", { timeout: -1 }, () => undefined),
      lotun("BeforeStep", () => undefined),
      lotun("AfterStep", () => undefined),
      lotun("defineParameterType", {
        name: "color",
        regexp: /red|blue/,
        transformer: () => "color",
      }),
      // No transformer: no code of the user's.
      lotun("defineParameterType", { name: "last", regexp: /last/ }),
      lotun("Given", "a {color} step", takes(30)),
      lotun("Given", "a {last} step", takes(30)),
    ]);
    const control = {
      timeouts: { hook: 50, globalHook: 60, scenario: 100 },
      beforeDefinition: record,
    };
    await settled(runtime.beforeAll(control));
    await settled(runtime.runScenario(feature.document, pickle, control));
    await settled(runtime.afterAll(control));
    const step = (text: string, left: number, ...before: unknown[]) => [
      ["BeforeStep", 50],
      ...before,
      [text, left],
      ["AfterStep", 50],
    ];
    expect(started).toEqual([
      ["Context", 60],
      ["BeforeAll", 60],
      ["World", 50],
      ["Before", 50],
      ...step("Given a red step", 100, ["ParameterType", 50]),
      ...step("When a blue step", 70, ["ParameterType", 50]),
      ...step("Then a last step", 40),
      ["After", 100],
      ["AfterAll", 60],
    ]);
  });

  test("`onTimeout` is told before the signal aborts, and says whether what the code throws then is the timeout's cause: its failure then", async () => {
    const own = new Error("the click's own");
    const other = new Error("another");
    const failureOf = async (code: () => unknown) => {
      const heard: unknown[] = [];
      let started: Parameters<BeforeDefinition>[0] | undefined;
      const { query } = await scenario([lotun("Before", code), ...steps()], {
        timeouts: { hook: 100 },
        beforeDefinition: (start) => {
          started ??= start;
        },
        onTimeout: (error) => {
          expect(error.timeout.definition).toBe(started?.definition);
          heard.push(error, started?.signal.aborted);
          return (thrown) => thrown === own;
        },
      });
      return { failures: failuresOf(query), heard };
    };
    const failing = (after: number, error: Error) => async () => {
      await takes(after)();
      throw error;
    };
    const caused = await failureOf(failing(120, own));
    expect(caused.failures).toEqual([own]);
    expect(caused.heard.map((it) => it && timeoutOf(it))[0]).toEqual([
      "hook",
      100,
      "Before",
    ]);
    expect(caused.heard[1]).toBe(false);
    // Another error, one too late, none, no end: the timeout the host was told of.
    for (const code of [
      failing(120, other),
      failing(700, own),
      takes(120),
      takes(1000),
    ]) {
      const { failures, heard } = await failureOf(code);
      expect(failures).toHaveLength(1);
      expect(failures[0]).toBe(heard[0]);
    }
  });

  test("a step's transformers, two of one type: `onTimeout`'s `definition` tells each apart", async () => {
    const started: CurrentDefinition[] = [];
    const heard: number[] = [];
    let calls = 0;
    await scenario(
      [
        lotun("defineParameterType", {
          name: "part",
          regexp: /a|red|blue|last/,
          // The first one given ends in time.
          transformer: () => takes((calls += 1) % 2 === 1 ? 10 : 1000)(),
        }),
        lotun("Given", "{part} {part} step", () => undefined),
      ],
      {
        timeouts: { hook: 100 },
        beforeDefinition: ({ definition }) => {
          started.push(definition);
        },
        onTimeout: ({ timeout: { definition } }) => {
          heard.push(started.indexOf(definition));
          return undefined;
        },
      },
    );
    expect(started.map(({ kind }) => kind)).toEqual([
      "ParameterType",
      "ParameterType",
    ]);
    expect(heard).toEqual([1]);
  });

  test("an `onTimeout` that knows no cause, or that throws: the timeout", async () => {
    for (const onTimeout of [
      () => undefined,
      () => {
        throw new Error("the host's");
      },
    ]) {
      const { query } = await scenario(
        [lotun("Before", takes(1000)), ...steps()],
        {
          timeouts: { hook: 100 },
          onTimeout,
        },
      );
      expect(failuresOf(query).map(timeoutOf)).toEqual([
        ["hook", 100, "Before"],
      ]);
    }
  });
});

describe("signals", () => {
  test("a fresh one each function: aborted with its timeout, or the run's reason; never once it settled, nor what cleans up by a cancel", async () => {
    const signals: [string, AbortSignal][] = [];
    const reason = new Error("cancelled");
    const controller = new AbortController();
    const { query } = await scenario(
      [
        lotun("Before", () => undefined),
        lotun("Given", "a red step", () => undefined),
        lotun("Given", "a blue step", () => {
          setTimeout(() => {
            controller.abort(reason);
          }, 10);
          return takes(1000)();
        }),
        lotun("After", takes(1000)),
      ],
      {
        timeouts: { hook: 100 },
        signal: controller.signal,
        beforeDefinition: ({ definition, signal }) => {
          signals.push([definition.kind, signal]);
        },
      },
    );
    const [cancelled, timeout] = failuresOf(query);
    expect(cancelled).toBe(reason);
    expect(timeoutOf(timeout)).toEqual(["hook", 100, "After"]);
    expect(
      signals.map(([kind, signal]) => [kind, signal.aborted && signal.reason]),
    ).toEqual([
      ["Before", false],
      ["Step", false],
      ["Step", reason],
      ["After", timeout],
    ]);
  });

  test("the plugin's code gets it, `signal` in its first argument, the one the host hears of: hooks, makers, transformers, steps, an extension's makers", async () => {
    const given = new Map<string, AbortSignal>();
    const heard = new Map<string, AbortSignal>();
    const code =
      (name: string) =>
      ({ signal }: { signal: AbortSignal }) => {
        given.set(name, signal);
        return name === "Step" ? undefined : "red";
      };
    const builder = {};
    const runtime = runtimeOf([
      lotun("makeContext", code("Context")),
      lotun("makeWorld", code("World")),
      ...[
        "BeforeAll",
        "Before",
        "BeforeStep",
        "AfterStep",
        "After",
        "AfterAll",
      ].map((method) =>
        lotun(method, (own: { signal: AbortSignal }) => void code(method)(own)),
      ),
      lotun("defineParameterType", {
        name: "color",
        regexp: /red|blue|last/,
        transformer: code("ParameterType"),
      }),
      lotun("Given", "a {color} step", code("Step")),
    ]);
    const control: RunControl = {
      beforeDefinition: ({ definition, signal }) => {
        heard.set(definition.kind, signal);
      },
    };
    await settled(runtime.beforeAll(control));
    await settled(runtime.runScenario(feature.document, pickle, control));
    await settled(runtime.afterAll(control));
    expect([...given.keys()].sort()).toEqual([...heard.keys()].sort());
    expect(given.size).toBe(10);
    for (const [kind, signal] of given) {
      expect(signal).toBe(heard.get(kind));
    }
    expect(new Set(given.values()).size).toBe(10);
    given.clear();
    const extended = runtimeOf([
      { ...lotun("makeContext", code("Context")), builder },
      { ...lotun("makeWorld", code("World")), builder },
      ...steps(),
    ]);
    await settled(extended.runScenario(feature.document, pickle, control));
    expect(given.get("Context")).toBe(heard.get("Context"));
    expect(given.get("World")).toBe(heard.get("World"));
  });

  test("a transformer that fails: the others' signals abort with it their cause, the step's code isn't called", async () => {
    const signals: AbortSignal[] = [];
    const own = new Error("no such color");
    const called = vi.fn();
    const type = (name: string, regexp: RegExp, transformer: () => unknown) =>
      lotun("defineParameterType", { name, regexp, transformer });
    const { query } = await scenario(
      [
        type("slow", /a/, takes(1000)),
        type("color", /red|blue|last/, async () => {
          await takes(10)();
          throw own;
        }),
        lotun("Given", "{slow} {color} step", called),
      ],
      {
        beforeDefinition: ({ signal }) => {
          signals.push(signal);
        },
      },
    );
    expect(failuresOf(query)).toEqual([own]);
    expect(called).not.toHaveBeenCalled();
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    expect((signals[0]?.reason as Error).cause).toBe(own);
  });

  test("told to stop, it has 500 ms to end before what cleans up runs; past them it's left running", async () => {
    const order: string[] = [];
    /** Waits for its signal, then for `cleanup`. */
    const stopping =
      (cleanup: number) =>
      async ({ signal }: { signal: AbortSignal }) => {
        await new Promise((resolve) => {
          signal.addEventListener("abort", resolve);
        });
        await takes(cleanup)();
        order.push("stopped");
      };
    for (const [cleanup, expected] of [
      [490, ["stopped", "After"]],
      [510, ["After", "stopped"]],
    ] as const) {
      for (const how of ["timeout", "cancel"]) {
        order.length = 0;
        const controller = new AbortController();
        if (how === "cancel") {
          setTimeout(() => {
            controller.abort(new Error("cancelled"));
          }, 10);
        }
        await scenario(
          [
            lotun("Before", stopping(cleanup)),
            lotun("After", () => void order.push("After")),
            ...steps(),
          ],
          {
            timeouts: how === "timeout" ? { hook: 100 } : {},
            signal: controller.signal,
          },
        );
        expect(order).toEqual(expected);
      }
    }
  });

  test("an uncaught error of code told to stop is dropped: its timeout is its failure", async () => {
    let fail: ((error: unknown) => void) | undefined;
    const runtime = createRuntime({
      calls: [lotun("Before", takes(1000)), ...steps()],
      conventions: presetConventions(),
      settings: pluginSettings(),
      environment: {
        uncaught: (heard) => {
          fail = heard;
          return () => {
            fail = undefined;
          };
        },
      },
    });
    setTimeout(() => {
      expect(fail).toBeDefined();
      fail?.(new Error("awaited by nobody"));
    }, 200);
    const { query } = await settled(
      runtime.runScenario(feature.document, pickle, {
        timeouts: { hook: 100 },
      }),
    );
    expect(failuresOf(query).map(timeoutOf)).toEqual([["hook", 100, "Before"]]);
    expect(fail).toBeUndefined();
  });
});

describe("a scenario's cancel", () => {
  const reason = new Error("cancelled");
  /** Every hook kind and step, `at` taking `milliseconds`, cancelled 10 ms into it. */
  const cancelledAt = async (
    at: string,
    milliseconds: number,
    control: ScenarioControl = {},
  ) => {
    const order: string[] = [];
    const controller = new AbortController();
    const code = (name: string) => () => {
      order.push(name);
      if (name !== at) {
        return undefined;
      }
      setTimeout(() => {
        controller.abort(reason);
      }, 10);
      return takes(milliseconds)();
    };
    const step = (name: string) => {
      let ran = 0;
      // The step hooks of the first step and the last: `BeforeStep 1`, …
      return () => code(`${name} ${String(++ran)}`)();
    };
    // Every group goes on after a failure: the cancel alone skips what's left.
    const { settings } = createPreset("@cucumber/cucumber");
    const { query, success } = await settled(
      runtimeOf(
        [
          lotun("makeWorld", code("World")),
          lotun("Before", code("Before 1")),
          lotun("Before", code("Before 2")),
          lotun("Before", code("Before 3")),
          lotun("BeforeStep", step("BeforeStep")),
          lotun("Given", "a red step", code("step 1")),
          lotun("Given", "a blue step", code("step 2")),
          lotun("Given", "a last step", code("step 3")),
          lotun("AfterStep", step("AfterStep")),
          lotun("After", code("After 2")),
          lotun("After", code("After 1")),
        ],
        settings,
      ).runScenario(feature.document, pickle, {
        ...control,
        signal: controller.signal,
      }),
    );
    return { order, success, failures: failuresOf(query), query };
  };
  const befores = ["World", "Before 1", "Before 2", "Before 3"];
  const stepOf = (n: number) => [
    `BeforeStep ${String(n)}`,
    `step ${String(n)}`,
    `AfterStep ${String(n)}`,
  ];
  const afters = ["After 1", "After 2"];
  const all = [...befores, ...stepOf(1), ...stepOf(2), ...stepOf(3), ...afters];

  // What ran: up to what was cancelled, then what cleans up, whether that ended in time or not.
  test.for([
    ["World", ["World"]],
    ["Before 1", ["World", "Before 1"]],
    ["Before 3", befores],
    ["BeforeStep 1", [...befores, "BeforeStep 1", "AfterStep 1"]],
    ["step 1", [...befores, ...stepOf(1)]],
    ["AfterStep 1", [...befores, ...stepOf(1)]],
    ["step 2", [...befores, ...stepOf(1), ...stepOf(2)]],
  ] as const)(
    "in %s: one failure, the reason; nothing else runs but what cleans up",
    async ([at, ran]) => {
      for (const milliseconds of [50, 2000]) {
        const { order, failures, success } = await cancelledAt(
          at,
          milliseconds,
        );
        // A World that wasn't made: no hook gets it.
        const cleanup = at === "World" && milliseconds === 2000 ? [] : afters;
        expect(order).toEqual([...ran, ...cleanup]);
        expect(failures).toEqual([reason]);
        expect(success).toBe(false);
      }
    },
  );

  test("a step that ends in time passed, the next one failed; one that doesn't failed", async () => {
    const stepStatuses = async (milliseconds: number) =>
      statusesOf((await cancelledAt("step 1", milliseconds)).query).slice(3, 6);
    expect(await stepStatuses(50)).toEqual(["PASSED", "FAILED", "SKIPPED"]);
    expect(await stepStatuses(2000)).toEqual(["FAILED", "SKIPPED", "SKIPPED"]);
  });

  test("with nothing left to run but what cleans up: the scenario passed; what cleans up isn't stopped, but by its own limit", async () => {
    for (const at of ["step 3", "AfterStep 3", "After 1", "After 2"]) {
      const { order, failures, success } = await cancelledAt(at, 50);
      expect(order).toEqual(all);
      expect(failures).toEqual([]);
      expect(success).toBe(true);
    }
    const slow = await cancelledAt("After 1", 2000);
    expect([slow.order, slow.failures]).toEqual([all, []]);
    const timedOut = await cancelledAt("After 1", 2000, {
      timeouts: { hook: 100 },
    });
    expect(timedOut.order).toEqual(all);
    expect(timedOut.failures.map(timeoutOf)).toEqual([["hook", 100, "After"]]);
  });

  test("a paused around is released, its code never called: the step's failure, the After hooks run", async () => {
    const { order, failures } = await cancelledAt("Before 3", 50, {
      around: ({ kind }, run) =>
        kind === "Step" || kind === "BeforeStep"
          ? new Promise(() => {})
          : run(),
    });
    expect(order).toEqual([...befores, ...afters]);
    expect(failures).toEqual([reason]);
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort(reason);
    }, 10);
    const called = vi.fn();
    const paused = await settled(
      runtimeOf([
        ...steps(called),
        lotun("After", () => called("After")),
      ]).runScenario(feature.document, pickle, {
        signal: controller.signal,
        around: ({ kind }, run) =>
          kind === "Step" ? new Promise(() => {}) : run(),
      }),
    );
    expect(failuresOf(paused.query)).toEqual([reason]);
    expect(called.mock.calls).toEqual([["After"]]);
  });
});

describe("the BeforeAll and AfterAll hooks' cancel", () => {
  const reason = new Error("cancelled");
  /** A run's hooks, `at` taking `milliseconds`, `beforeAll` cancelled 10 ms into it. */
  const cancelledAt = async (at: string, milliseconds: number) => {
    const order: string[] = [];
    const controller = new AbortController();
    const code = (name: string) => () => {
      order.push(name);
      if (name !== at) {
        return undefined;
      }
      setTimeout(() => {
        controller.abort(reason);
      }, 10);
      return takes(milliseconds)();
    };
    // Every group goes on after a failure: the cancel alone skips what's left.
    const runtime = runtimeOf(
      [
        lotun("makeContext", code("Context")),
        lotun("BeforeAll", code("BeforeAll 1")),
        lotun("BeforeAll", code("BeforeAll 2")),
        lotun("BeforeAll", code("BeforeAll 3")),
        lotun("AfterAll", code("AfterAll 2")),
        lotun("AfterAll", code("AfterAll 1")),
      ],
      createPreset("@cucumber/cucumber").settings,
    );
    const { signal } = controller;
    const beforeAll = await settled(runtime.beforeAll({ signal }));
    const afterAll = await settled(runtime.afterAll({ signal }));
    return { order, beforeAll, afterAll };
  };
  const afters = ["AfterAll 1", "AfterAll 2"];

  test("a BeforeAll hook that doesn't end fails with the reason, one that ends in time passed and the next fails; the rest skipped, the AfterAll hooks run", async () => {
    const statuses = {
      50: ["PASSED", "FAILED", "SKIPPED"],
      2000: ["FAILED", "SKIPPED", "SKIPPED"],
    };
    for (const milliseconds of [50, 2000] as const) {
      const { order, beforeAll, afterAll } = await cancelledAt(
        "BeforeAll 1",
        milliseconds,
      );
      expect(order).toEqual(["Context", "BeforeAll 1", ...afters]);
      expect(beforeAll.success).toBe(false);
      expect(statusesOf(beforeAll.query)).toEqual(statuses[milliseconds]);
      expect(failuresOf(beforeAll.query)).toEqual([reason]);
      expect(afterAll.success).toBe(true);
    }
  });

  test("the context's maker too: no hook gets a context that wasn't made", async () => {
    const { order, beforeAll } = await cancelledAt("Context", 2000);
    expect(order).toEqual(["Context"]);
    expect(beforeAll.success).toBe(false);
    expect(failuresOf(beforeAll.query)).toEqual([reason]);
  });

  test("an AfterAll hook running isn't stopped", async () => {
    const { order, beforeAll, afterAll } = await cancelledAt(
      "AfterAll 1",
      2000,
    );
    expect(order).toEqual([
      "Context",
      "BeforeAll 1",
      "BeforeAll 2",
      "BeforeAll 3",
      ...afters,
    ]);
    expect([beforeAll.success, afterAll.success]).toEqual([true, true]);
  });
});

describe("a scenario without steps", () => {
  const empty = gherkinOf(
    "Feature: A\n  Scenario: none\n",
    "features/empty.feature",
  );
  const [pickle] = empty.pickles as [(typeof empty.pickles)[0]];

  test("its After hooks are After hooks: they run after a failed Before hook, given the result, within their own limit, after `stepsEnded`, whatever the cancel", async () => {
    const order: unknown[] = [];
    const failure = new Error("no");
    const controller = new AbortController();
    const { query } = await settled(
      runtimeOf([
        lotun("Before", () => {
          controller.abort(new Error("cancelled"));
          throw failure;
        }),
        lotun("After", ({ result, willBeRetried }: Record<string, unknown>) => {
          order.push([(result as { status: string }).status, willBeRetried]);
        }),
      ]).runScenario(empty.document, pickle, {
        signal: controller.signal,
        moreAttemptsRemaining: true,
        timeouts: { hook: 100, afterHook: 200 },
        beforeDefinition: ({ definition, timeout }) => {
          order.push([definition.kind, timeout]);
        },
        stepsEnded: () => void order.push("steps ended"),
      }),
    );
    expect(order).toEqual([
      ["Before", 100],
      "steps ended",
      ["After", 200],
      ["FAILED", true],
    ]);
    expect(statusesOf(query)).toEqual(["FAILED", "PASSED"]);
    expect(failuresOf(query)).toEqual([failure]);
  });
});

describe("`skipRemainingHooks`: whether a failed hook skips the rest of its group", () => {
  const presets = [
    ["@lotun/vitest-cucumber", true],
    ["@cucumber/cucumber", false],
  ] as const;

  test.for(presets)(
    "%s's settings: skipped %s in every group but Before's (both skip it)",
    async ([name, skips]) => {
      const order: string[] = [];
      const run = async (kind: string) => {
        order.length = 0;
        const hook = (method: string, label: string, fails: boolean) =>
          lotun(method, () => {
            order.push(label);
            if (fails) {
              throw new Error(label);
            }
          });
        const kinds = ["BeforeAll", "Before", "BeforeStep"];
        const cleanups = ["AfterStep", "After", "AfterAll"];
        const runtime = createRuntime({
          calls: [
            ...kinds.flatMap((method) => [
              hook(method, `${method} 1`, method === kind),
              hook(method, `${method} 2`, false),
            ]),
            // In reverse: the last defined runs first.
            ...cleanups.flatMap((method) => [
              hook(method, `${method} 2`, false),
              hook(method, `${method} 1`, method === kind),
            ]),
            // The first step alone runs: the others are skipped after it.
            lotun("Given", "a {word} step", () => {
              order.push("step");
              return "skipped";
            }),
          ],
          conventions: presetConventions(),
          settings: createPreset(name).settings,
        });
        const runs = [
          await settled(runtime.beforeAll()),
          await settled(runtime.runScenario(feature.document, pickle)),
          await settled(runtime.afterAll()),
        ];
        const second = `${kind} 2`;
        return {
          order: [...order],
          second: order.includes(second),
          runs,
        };
      };
      for (const kind of [
        "BeforeAll",
        "BeforeStep",
        "AfterStep",
        "After",
        "AfterAll",
      ]) {
        const { second, order: ran, runs } = await run(kind);
        expect([kind, second]).toEqual([kind, !skips]);
        // The other groups run all the same: what cleans up, always.
        expect(ran).toContain("AfterAll 1");
        expect(runs.some(({ success }) => !success)).toBe(true);
      }
      const before = await run("Before");
      expect(before.second).toBe(false);
      expect(before.order).not.toContain("step");
      expect(before.order).toContain("After 1");
      expect(before.order).toContain("After 2");
      // A failed BeforeStep: the step isn't called, its AfterStep hooks are.
      const beforeStep = await run("BeforeStep");
      expect(beforeStep.order).not.toContain("step");
      expect(beforeStep.order).toContain("AfterStep 1");
    },
  );

  test("`before: false`: the Before hooks left run after a failed one, the steps still skipped", async () => {
    const order: string[] = [];
    const settings = pluginSettings();
    const { query } = await settled(
      runtimeOf(
        [
          lotun("Before", () => {
            throw new Error("no");
          }),
          lotun("Before", () => void order.push("Before 2")),
          ...steps(() => void order.push("step")),
        ],
        {
          skipRemainingHooks: { ...settings.skipRemainingHooks, before: false },
        },
      ).runScenario(feature.document, pickle),
    );
    expect(order).toEqual(["Before 2"]);
    expect(statusesOf(query).slice(0, 3)).toEqual([
      "FAILED",
      "PASSED",
      "SKIPPED",
    ]);
  });

  test("a skipped hook's messages: a run hook's and an After hook's `SKIPPED`, not a failure", async () => {
    const failing = () => {
      throw new Error("no");
    };
    const runtime = runtimeOf([
      lotun("BeforeAll", failing),
      lotun("BeforeAll", () => undefined),
      lotun("After", () => undefined),
      lotun("After", failing),
      ...steps(),
    ]);
    const beforeAll = await settled(runtime.beforeAll());
    expect(statusesOf(beforeAll.query)).toEqual(["FAILED", "SKIPPED"]);
    const run = await settled(runtime.runScenario(feature.document, pickle));
    expect(statusesOf(run.query).slice(-2)).toEqual(["FAILED", "SKIPPED"]);
  });
});
