// What bounds a run's functions (`RunControl`): each one's own limit, else its kind's, else the
// scenario's time shared, code that ends past its limit, `beforeDefinitionStart`, each
// function's own signal, the time it has to end once it's stopped, a scenario's cancel, the global hooks'; a scenario without steps; and what a failed hook skips (`SkipRemainingHooks`).
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { gherkinOf } from "../../__tests__/gherkinOf.ts";
import { pluginSettings, presetConventions } from "../../__tests__/presets.ts";
import { createPreset } from "../../presets/presets.ts";
import type { CurrentDefinition } from "../../types/around.ts";
import type {
  InvocationResult,
  InvocationScenario,
  Settings,
} from "../../types/convention.ts";
import type { Query } from "../../types/query.ts";
import type {
  BeforeFailure,
  RunControl,
  ScenarioControl,
  TransformError,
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
  settled(
    runtimeOf(calls).runScenario({
      gherkinDocument: feature.document,
      pickle,
      ...control,
    }),
  );

/** The steps, each doing `code`'s. */
const steps = (code: () => unknown = () => undefined) => [
  lotun("Given", "a {word} step", code),
];

/** A timeout as a test reads it: its limit, its milliseconds, what ran. */
const timeoutOf = (error: unknown) => {
  if (!(error instanceof RuntimeError) || !error.timeout) {
    throw new Error("not a timeout", { cause: error });
  }
  const { kind, milliseconds } = error.timeout;
  return [kind, milliseconds, error.definition?.kind];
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
        await settled(
          runtime.runScenario({
            gherkinDocument: feature.document,
            pickle,
            ...control,
          }),
        ),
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
        runtime.runScenario({
          gherkinDocument: feature.document,
          pickle,
          ...control,
        }),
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
        }).runScenario({
          gherkinDocument: feature.document,
          pickle,
          ...control,
        }),
      );
    expect((await slowHook()).success).toBe(false);
    expect((await slowHook({ timeouts: { hook: 100 } })).success).toBe(true);
    expect((await slowHook({ timeouts: { hook: 0 } })).success).toBe(true);
  });

  test("a limit given as `undefined` is the settings'", async () => {
    const limits = { hook: 10, globalHook: 11, step: 12 };
    const runtime = runtimeOf(
      [
        lotun("BeforeAll", takes(50)),
        lotun("Before", takes(50)),
        ...steps(takes(50)),
      ],
      { timeouts: limits },
    );
    const control = {
      timeouts: { hook: undefined, globalHook: undefined, step: undefined },
    };
    const all = await settled(runtime.beforeAll(control));
    expect(failuresOf(all.query).map(timeoutOf)).toEqual([
      ["hook", 11, "BeforeAll"],
    ]);
    const hook = await settled(
      runtime.runScenario({
        gherkinDocument: feature.document,
        pickle,
        ...control,
      }),
    );
    expect(failuresOf(hook.query).map(timeoutOf)).toEqual([
      ["hook", 10, "Before"],
    ]);
    const step = await settled(
      runtimeOf(steps(takes(50)), { timeouts: limits }).runScenario({
        gherkinDocument: feature.document,
        pickle,
        ...control,
      }),
    );
    expect(failuresOf(step.query).map(timeoutOf)).toEqual([
      ["step", 12, "Step"],
    ]);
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
          runtime.runScenario({
            gherkinDocument: feature.document,
            pickle,
            ...control,
          }),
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
        (
          await settled(
            made.runScenario({ gherkinDocument: feature.document, pickle }),
          )
        ).query,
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
      }).runScenario({ gherkinDocument: feature.document, pickle }),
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
    expect(await withDefault(0)).toEqual([["scenario", 100, "Step"]]);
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
        await settled(
          runtime.runScenario({
            gherkinDocument: feature.document,
            pickle,
            ...control,
          }),
        ),
        await settled(runtime.afterAll(control)),
      ];
      return runs.flatMap(({ query }) => failuresOf(query)).map(timeoutOf);
    };
    // 20 + 20, then three times 5 + 10 + the step's + 5: 127 at 9 ms a step.
    expect(await run(9)).toEqual([]);
    expect(await run(30)).toEqual([["scenario", 130, "Step"]]);
  });

  test("an around may wait as long as it likes, before the code and after it: only the code is timed", async () => {
    const waited: string[] = [];
    const run = (around: number, code: number) =>
      scenario(
        [
          lotun("Before", takes(20)),
          ...steps(takes(code)),
          lotun("AfterStep", takes(20)),
          lotun("After", takes(20)),
        ],
        {
          timeouts: { hook: 50, scenario: 100 },
          around: async ({ kind }, runCode) => {
            await takes(around)();
            await runCode();
            await takes(around)();
            waited.push(kind);
          },
        },
      ).then(({ query }) => failuresOf(query).map(timeoutOf));
    expect(await run(60_000, 30)).toEqual([]);
    expect(waited).toEqual([
      "Before",
      ...["Step", "AfterStep", "Step", "AfterStep", "Step", "AfterStep"],
      "After",
    ]);
    // The same code a little longer: its own time is counted.
    expect(await run(60_000, 40)).toEqual([["scenario", 100, "Step"]]);
  });

  test("the host's `beforeDefinitionStart` and `beforeFailure` may take as long as they like: only the code is timed", async () => {
    const run = async (code: number) => {
      const runtime = createRuntime({
        calls: [
          lotun("Before", takes(20)),
          lotun("Given", "a {word} step", async () => {
            await takes(code)();
            throw new Error("no stock");
          }),
          lotun("AfterStep", takes(50)),
        ],
        conventions: presetConventions(),
        settings: { ...pluginSettings(), timeouts: {} },
        environment: environment(),
      });
      const { query } = await settled(
        runtime.runScenario({
          gherkinDocument: feature.document,
          pickle,
          timeouts: { scenario: 100 },
          beforeDefinitionStart: blocks(60_000),
          beforeFailure: async () => {
            await takes(60_000)();
          },
        }),
      );
      return query;
    };
    const failed = await run(20);
    expect(failuresOf(failed)).toEqual([new Error("no stock")]);
    // The same code a little longer: its own time is counted.
    const [, timeout] = failuresOf(await run(40));
    expect(timeoutOf(timeout)).toEqual(["scenario", 100, "AfterStep"]);
  });

  test("a failed step's duration: its code's, without the host's `beforeFailure`", async () => {
    const { query } = await scenario(
      steps(async () => {
        await takes(20)();
        throw new Error("no stock");
      }),
      {
        beforeFailure: async () => {
          await takes(60_000)();
        },
      },
    );
    const [first] = query.testStepResults();
    expect(first?.result).toMatchObject({
      status: "FAILED",
      duration: { seconds: 0, nanos: 20_000_000 },
    });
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

  test("code that ends past its limit without its timer having fired (it blocked) fails; its own error stays its failure; with none left of the shared time, one that ends at once passes, one that waits fails", async () => {
    const own = new Error("its own");
    const failures = async (first: SupportCall, control: RunControl) => {
      const { query } = await settled(
        createRuntime({
          calls: [first, ...(first.method === "Given" ? [] : steps())],
          conventions: presetConventions(),
          settings: pluginSettings(),
          environment: environment(),
        }).runScenario({
          gherkinDocument: feature.document,
          pickle,
          ...control,
        }),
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
    // The first After hook spends all the time the two share.
    const spent = async (last: () => unknown) => {
      const settings = pluginSettings();
      const { query } = await settled(
        createRuntime({
          calls: [
            ...steps(),
            lotun("After", last),
            lotun("After", blocks(150)),
          ],
          conventions: presetConventions(),
          settings: {
            ...settings,
            skipRemainingHooks: {
              ...settings.skipRemainingHooks,
              after: false,
            },
          },
          environment: environment(),
        }).runScenario({
          gherkinDocument: feature.document,
          pickle,
          timeouts: { scenario: 100 },
        }),
      );
      return failuresOf(query).map(timeoutOf);
    };
    const first = ["scenario", 100, "After"];
    expect(await spent(() => undefined)).toEqual([first]);
    expect(await spent(takes(20))).toEqual([first, first]);
  });

  test("a scenario's `0` is no limit", async () => {
    const { success } = await scenario(steps(takes(50)), {
      timeouts: { scenario: 0 },
    });
    expect(success).toBe(true);
  });

  test("a limit longer than a timer takes doesn't fire at once", async () => {
    const run = await scenario(steps(takes(10)), {
      timeouts: { step: Number.POSITIVE_INFINITY, hook: 2 ** 40 },
    });
    expect(run.success).toBe(true);
  });
});

describe("`beforeDefinitionStart`", () => {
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
      beforeDefinitionStart: record,
    };
    await settled(runtime.beforeAll(control));
    await settled(
      runtime.runScenario({
        gherkinDocument: feature.document,
        pickle,
        ...control,
      }),
    );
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

  test("its signal aborts for the timeout, what the failure is; a listener added there hears of it before the code's own", async () => {
    const heard: unknown[] = [];
    const { query } = await scenario(
      [
        lotun("Before", ({ signal }: { signal: AbortSignal }) => {
          signal.addEventListener("abort", () => heard.push("the code's"));
          return takes(1000)();
        }),
        ...steps(),
      ],
      {
        timeouts: { hook: 100 },
        beforeDefinitionStart: ({ definition, signal }) => {
          signal.addEventListener("abort", () => {
            const error = signal.reason as RuntimeError;
            expect(error.definition).toBe(definition);
            heard.push(error);
          });
        },
      },
    );
    expect(timeoutOf(heard[0])).toEqual(["hook", 100, "Before"]);
    expect(heard[1]).toBe("the code's");
    expect(failuresOf(query)).toHaveLength(1);
    expect(failuresOf(query)[0]).toBe(heard[0]);
  });

  test("a step's transformers, two of one type, run at once: each has its own signal", async () => {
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
        beforeDefinitionStart: ({ definition, signal }) => {
          const index = started.push(definition) - 1;
          signal.addEventListener("abort", () => heard.push(index));
        },
      },
    );
    expect(started.map(({ kind }) => kind)).toEqual([
      "ParameterType",
      "ParameterType",
    ]);
    expect(heard).toEqual([1]);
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
        beforeDefinitionStart: ({ definition, signal }) => {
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
      beforeDefinitionStart: ({ definition, signal }) => {
        heard.set(definition.kind, signal);
      },
    };
    await settled(runtime.beforeAll(control));
    await settled(
      runtime.runScenario({
        gherkinDocument: feature.document,
        pickle,
        ...control,
      }),
    );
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
    await settled(
      extended.runScenario({
        gherkinDocument: feature.document,
        pickle,
        ...control,
      }),
    );
    expect(given.get("Context")).toBe(heard.get("Context"));
    expect(given.get("World")).toBe(heard.get("World"));
  });

  describe("a step's transformers, each on its own as a hook is", () => {
    const own = new Error("no such color");
    const late = new Error("no such size");
    const type = (name: string, regexp: RegExp, transformer: () => unknown) =>
      lotun("defineParameterType", { name, regexp, transformer });
    /** Throws `error` after `milliseconds`. */
    const failsIn = (milliseconds: number, error: unknown) => async () => {
      await takes(milliseconds)();
      throw error;
    };
    /** Runs `{size} {color} step`, cancelled after 5 ms if `reason`: what it did. */
    const run = async (
      size: () => unknown,
      color: () => unknown,
      reason?: Error,
    ) => {
      const signals: AbortSignal[] = [];
      const called = vi.fn();
      const after = vi.fn();
      const controller = new AbortController();
      if (reason) {
        setTimeout(() => {
          controller.abort(reason);
        }, 5);
      }
      const { query } = await scenario(
        [
          type("size", /a/, size),
          type("color", /red|blue|last/, color),
          lotun("Given", "{size} {color} step", called),
          lotun(
            "After",
            ({ result }: { result: InvocationResult }) =>
              void after(...result.errors),
          ),
        ],
        {
          timeouts: { hook: 100 },
          signal: controller.signal,
          beforeDefinitionStart: ({ definition, signal }) => {
            if (definition.kind === "ParameterType") {
              signals.push(signal);
            }
          },
        },
      );
      expect(called).not.toHaveBeenCalled();
      return {
        failures: query
          .results()
          .flatMap(({ failures }) => failures)
          .map(({ value, stopped }) => (stopped ? [stopped, value] : value)),
        aborted: signals.map(({ aborted }) => aborted),
        after: after.mock.calls,
      };
    };

    test("one fails: the other isn't stopped, and is waited for", async () => {
      let ended = false;
      const slow = async () => {
        await takes(50)();
        ended = true;
      };
      expect(await run(slow, failsIn(10, own))).toEqual({
        failures: [own],
        aborted: [false, false],
        after: [[own]],
      });
      expect(ended).toBe(true);
    });

    test("both fail: both are the step's, in the arguments' order", async () => {
      expect(await run(failsIn(50, late), failsIn(10, own))).toEqual({
        failures: [late, own],
        aborted: [false, false],
        after: [[late, own]],
      });
    });

    test("both fail with one error (an uncaught one reaches each that runs): it's there once", async () => {
      expect(await run(failsIn(50, own), failsIn(10, own))).toEqual({
        failures: [own],
        aborted: [false, false],
        after: [[own]],
      });
    });

    test("cancelled: the reason once, then what one threw after it; one that failed before it first", async () => {
      const reason = new Error("cancelled");
      const cancel = ["cancelled", reason];
      const toHook = new Error("scenario cancelled", { cause: reason });
      for (const [size, color] of [
        [takes(10), failsIn(50, own)],
        [failsIn(50, own), takes(10)],
      ] as const) {
        expect(await run(size, color, reason)).toEqual({
          failures: [cancel, ["cancelled", own]],
          aborted: [true, true],
          after: [[toHook, own]],
        });
      }
      expect((await run(takes(10), takes(50), reason)).failures).toEqual([
        cancel,
      ]);
      expect((await run(takes(10), takes(1000), reason)).failures).toEqual([
        cancel,
        ["cancelled", expect.objectContaining({ kind: "timeout" })],
      ]);
      expect(await run(takes(50), failsIn(1, own), reason)).toMatchObject({
        failures: [own, cancel],
        after: [[own, toHook]],
      });
    });
  });

  test("out of its time, it's left running and what cleans up runs; cancelled, it's waited for within its time", async () => {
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
    for (const [how, hook, cleanup, expected] of [
      ["timeout", 100, 50, ["After", "stopped"]],
      ["cancel", 1000, 980, ["stopped", "After"]],
      ["cancel", 1000, 1000, ["After", "stopped"]],
      ["cancel", 0, 60_000, ["stopped", "After"]],
    ] as const) {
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
        { timeouts: { hook }, signal: controller.signal },
      );
      expect(order).toEqual(expected);
    }
  });

  describe("an uncaught error once its signal aborted", () => {
    const reason = new Error("cancelled");
    /** Runs a Before hook that takes 1000 ms, `uncaught` heard one turn after its signal aborts. */
    const run = async (uncaught: Error, cancelledAfter?: number) => {
      let fail: ((error: unknown) => void) | undefined;
      const heard: boolean[] = [];
      const ended: number[] = [];
      const runtime = createRuntime({
        calls: [
          lotun("Before", ({ signal }: { signal: AbortSignal }) => {
            signal.addEventListener("abort", () => {
              // As a rejection nobody handles reaches the environment: once what runs is done.
              setTimeout(() => {
                heard.push(fail !== undefined);
                fail?.(uncaught);
              }, 0);
            });
            return takes(1000)();
          }),
          lotun("After", () => void ended.push(performance.now())),
          ...steps(),
        ],
        conventions: presetConventions(),
        settings: pluginSettings(),
        environment: {
          uncaught: (listener) => {
            fail = listener;
            return () => {
              fail = undefined;
            };
          },
        },
      });
      const controller = new AbortController();
      if (cancelledAfter !== undefined) {
        setTimeout(() => {
          controller.abort(reason);
        }, cancelledAfter);
      }
      const started = performance.now();
      const { query } = await settled(
        runtime.runScenario({
          gherkinDocument: feature.document,
          pickle,
          timeouts: { hook: 100 },
          signal: controller.signal,
        }),
      );
      expect(heard).toEqual([true]);
      expect(fail).toBeUndefined();
      return {
        failures: query.results().flatMap(({ failures }) => failures),
        took: (ended[0] ?? 0) - started,
      };
    };

    test("out of its time: dropped, its timeout is its failure", async () => {
      const { failures } = await run(new Error("awaited by nobody"));
      expect(failures.map(({ value }) => timeoutOf(value))).toEqual([
        ["hook", 100, "Before"],
      ]);
    });

    test("cancelled: it ends it at once, after the cancel's reason, unless it's that", async () => {
      const own = new Error("a timer's");
      for (const [uncaught, thrown] of [
        [own, [reason, own]],
        [reason, [reason]],
      ] as const) {
        const { failures, took } = await run(uncaught, 50);
        expect(failures.map(({ value }) => value)).toEqual(thrown);
        expect(failures.every(({ stopped }) => stopped === "cancelled")).toBe(
          true,
        );
        expect(took).toBeLessThan(100);
      }
    });
  });
});

describe("the host's `beforeFailure` and `transformError`", () => {
  const thrown = new Error("no");
  const other = new Error("the host's");
  const fails = () => {
    throw thrown;
  };
  /** Both ways code throws. */
  const failing = [fails, () => Promise.reject(thrown)];
  const told = async (
    calls: SupportCall[],
    {
      control,
      wait,
      give,
    }: {
      control?: ScenarioControl;
      wait?: BeforeFailure;
      give?: TransformError;
    } = {},
  ) => {
    /** Each call of the two, in order. */
    const heard: {
      by: "failure" | "transform";
      kind: string;
      error: unknown;
      value?: unknown;
      started: boolean;
      stopped?: string;
    }[] = [];
    const started = new Set<unknown>();
    const { query } = await scenario(calls, {
      ...control,
      beforeDefinitionStart: ({ definition }) => {
        started.add(definition);
      },
      beforeFailure: (failed) => {
        const { definition, error } = failed;
        heard.push({
          by: "failure",
          kind: definition.kind,
          error,
          started: started.has(definition),
        });
        return wait?.(failed);
      },
      transformError: (failed) => {
        const { definition, error, value, stopped } = failed;
        heard.push({
          by: "transform",
          kind: definition.kind,
          error,
          value,
          started: started.has(definition),
          ...(stopped && { stopped }),
        });
        return give ? give(failed) : error;
      },
    });
    const failures = [
      ...query.results().flatMap(({ failures: of }) => of),
      ...query.testRunFailures(),
    ];
    return { heard, failures };
  };

  test("told of what a function threw, once each, by the definition it was started with; the error `transformError` gives is reported", async () => {
    for (const code of failing) {
      const { heard, failures } = await told([
        lotun("Before", code),
        ...steps(),
      ]);
      const failed = { kind: "Before", error: thrown, started: true };
      expect(heard).toEqual([
        { by: "failure", ...failed },
        { by: "transform", ...failed, value: thrown },
      ]);
      expect(failures.map(({ value }) => value)).toEqual([thrown]);
    }
    const { failures } = await told([lotun("Before", fails), ...steps()], {
      give: () => other,
    });
    expect(failures).toMatchObject([
      { value: other, definition: { kind: "Before" } },
    ]);
    expect((await told(steps())).heard).toEqual([]);
  });

  test("a hook gets the error given, what `beforeFailure` returns says nothing", async () => {
    let errors: unknown;
    await told(
      [
        lotun("After", ({ result }: { result: { errors: Error[] } }) => {
          ({ errors } = result);
        }),
        ...steps(fails),
      ],
      { wait: () => new Error("ignored") as never, give: () => other },
    );
    expect(errors).toEqual([other]);
  });

  test("a function that can't be called: `transformError` alone, it never started", async () => {
    const { heard, failures } = await told(
      [
        cucumber("Before", (one: unknown, two: unknown, more: unknown) => [
          one,
          two,
          more,
        ]),
        ...steps(),
      ],
      { give: () => other },
    );
    expect(heard).toMatchObject([
      { by: "transform", kind: "Before", started: false },
    ]);
    expect(failures.map(({ value }) => value)).toEqual([other]);
  });

  test("of a timeout before its signal aborts: waited for, what the code does meanwhile dropped", async () => {
    const order: string[] = [];
    const { heard, failures } = await told(
      [
        lotun("Before", async ({ signal }: { signal: AbortSignal }) => {
          signal.addEventListener("abort", () => order.push("aborted"));
          await takes(150)();
          order.push("ended");
          throw thrown;
        }),
        lotun("After", () => void order.push("After")),
        ...steps(),
      ],
      {
        control: { timeouts: { hook: 100 } },
        wait: async () => {
          await takes(100)();
          order.push("waited");
        },
        give: () => {
          order.push("given");
          return other;
        },
      },
    );
    expect(heard.map(({ error }) => timeoutOf(error))).toEqual([
      ["hook", 100, "Before"],
      ["hook", 100, "Before"],
    ]);
    expect(order).toEqual(["ended", "waited", "aborted", "given", "After"]);
    expect(failures.map(({ value }) => value)).toEqual([other]);
  });

  test("a `beforeFailure` that takes longer than the function's limit: the function is over, its signal doesn't abort", async () => {
    for (const code of failing) {
      let signal: AbortSignal | undefined;
      const { heard, failures } = await settled(
        told(
          [
            lotun(
              "Before",
              { timeout: 30 },
              (made: { signal: AbortSignal }) => {
                signal = made.signal;
                return code();
              },
            ),
            ...steps(),
          ],
          { wait: () => takes(80)() as Promise<void> },
        ),
      );
      expect(heard).toHaveLength(2);
      expect(failures.map(({ value }) => value)).toEqual([thrown]);
      expect(signal?.aborted).toBe(false);
    }
  });

  test("what was thrown is no Error: both get the one a hook gets, `transformError` the value too; the same one back, the value is reported as it was", async () => {
    for (const [value, text] of [
      ["no stock", "no stock"],
      [{ code: 1 }, "{ code: 1 }"],
    ] as const) {
      let errors: Error[] = [];
      const calls = [
        lotun("After", ({ result }: { result: { errors: Error[] } }) => {
          ({ errors } = result);
        }),
        ...steps(() => {
          throw value;
        }),
      ];
      const kept = await told(calls);
      expect(kept.heard.map(({ by }) => by)).toEqual(["failure", "transform"]);
      for (const { error } of kept.heard) {
        expect(error).toEqual(
          new Error(`Thrown value: ${text}`, { cause: value }),
        );
        expect(error).toBe(errors[0]);
      }
      expect(kept.heard[1]?.value).toBe(value);
      expect(kept.failures.map(({ value: of }) => of)).toEqual([value]);
      const prefixed = await told(calls, {
        give: ({ error }) =>
          new Error(`[host] ${error.message}`, { cause: error }),
      });
      expect(prefixed.failures).toMatchObject([
        { value: { message: `[host] Thrown value: ${text}` } },
      ]);
      expect(errors).toEqual([prefixed.failures[0]?.value]);
    }
  });

  test("of a cancel: `transformError` alone, its reason the cause, then what the code threw; cancelled, whatever it gives", async () => {
    const reason = new Error("cancelled");
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort(reason);
    }, 10);
    const { heard, failures } = await told(
      [
        lotun("Before", async () => {
          await takes(50)();
          throw thrown;
        }),
        ...steps(),
      ],
      { control: { signal: controller.signal }, give: () => other },
    );
    const stopped = { by: "transform", stopped: "cancelled" };
    expect(heard).toMatchObject([
      {
        ...stopped,
        error: { message: "scenario cancelled", cause: reason },
        value: reason,
      },
      { ...stopped, error: thrown, value: thrown },
    ]);
    expect(failures).toMatchObject([
      { value: other, stopped: "cancelled" },
      { value: other, stopped: "cancelled" },
    ]);
  });

  test("of a cancel before the scenario began: the same for whichever function is the first to run, a step's its failure too", async () => {
    const reason = new Error("cancelled");
    const signal = AbortSignal.abort(reason);
    const first: [kind: string, calls: SupportCall[]][] = [
      ["World", [lotun("makeWorld", fails)]],
      ["Before", [lotun("Before", fails)]],
      ["Step", [lotun("BeforeStep", fails)]],
    ];
    for (const [kind, calls] of first) {
      const { heard, failures } = await told([...calls, ...steps(fails)], {
        control: { signal },
        give: () => other,
      });
      expect(heard).toEqual([
        {
          by: "transform",
          kind,
          error: new Error("scenario cancelled", { cause: reason }),
          value: reason,
          started: false,
          stopped: "cancelled",
        },
      ]);
      expect(failures).toEqual([
        {
          value: other,
          stopped: "cancelled",
          definition: expect.objectContaining({ kind }) as object,
        },
      ]);
    }
  });

  test("one that throws: the function's own error stays", async () => {
    const throws = () => {
      throw other;
    };
    for (const hooks of [
      { wait: throws },
      { wait: () => Promise.reject(other) },
      { give: throws },
    ]) {
      const { failures } = await told(
        [lotun("Before", () => Promise.reject(thrown)), ...steps()],
        hooks,
      );
      expect(failures.map(({ value }) => value)).toEqual([thrown]);
    }
  });
});

describe("what stopped code fails with", () => {
  const own = new Error("can't close the database");
  /** Code told to stop: it ends at once, as `end` does with its signal's reason. */
  const stopping =
    (end: (reason: unknown) => unknown) =>
    ({ signal }: { signal: AbortSignal }) =>
      new Promise((resolve) => {
        signal.addEventListener("abort", () => {
          resolve(signal.reason);
        });
      }).then(end);
  const failing = stopping(() => Promise.reject(own));
  /** What code does once it's told to stop: ends well, throws its own, the reason, nothing; or goes on. */
  const ends = [
    stopping(() => "done"),
    (parameter: { signal: AbortSignal; scenario: InvocationScenario }) =>
      stopping(() => parameter.scenario.skip())(parameter),
    failing,
    stopping((reason) => Promise.reject(reason as Error)),
    stopping((cause) => Promise.reject(new Error("aborted", { cause }))),
    stopping(() => Promise.reject()),
    takes(2000),
  ];
  const allOf = (query: Query) => [
    ...query.results().flatMap(({ failures }) => failures),
    ...query.testRunFailures(),
  ];

  test("a timeout: the timeout alone, whatever the code did, wherever it ran", async () => {
    const limits = { timeouts: { hook: 100, globalHook: 100, step: 100 } };
    for (const code of ends) {
      const { query } = await scenario(
        [lotun("Given", "a {word} step", code)],
        limits,
      );
      expect(allOf(query).map(({ value }) => timeoutOf(value))).toEqual([
        ["step", 100, "Step"],
      ]);
      expect(statusesOf(query)).toEqual(["FAILED", "SKIPPED", "SKIPPED"]);
    }
    const type = {
      name: "color",
      regexp: /red|blue|last/,
      transformer: failing,
    };
    for (const [kind, calls] of [
      ["Before", [lotun("Before", failing), ...steps()]],
      ["After", [lotun("After", failing), ...steps()]],
      ["BeforeStep", [lotun("BeforeStep", failing), ...steps()]],
      ["World", [lotun("makeWorld", failing), ...steps()]],
      ["Context", [lotun("makeContext", failing), lotun("makeWorld", () => 1)]],
      [
        "ParameterType",
        [
          lotun("defineParameterType", type),
          lotun("Given", "a {color} step", () => undefined),
        ],
      ],
    ] as const) {
      const { query, success } = await scenario([...calls], limits);
      expect(success).toBe(false);
      expect(allOf(query).map(({ value }) => timeoutOf(value)[2])).toEqual([
        kind,
      ]);
    }
    for (const kind of ["BeforeAll", "AfterAll"] as const) {
      const runtime = runtimeOf([lotun(kind, failing)]);
      const before = await settled(runtime.beforeAll(limits));
      const { query } =
        kind === "BeforeAll" ? before : await settled(runtime.afterAll(limits));
      expect(allOf(query).map(({ value }) => timeoutOf(value)[2])).toEqual([
        kind,
      ]);
    }
  });

  test("a cancel: its reason, then what the code threw, or its timeout at its limit; it's skipped", async () => {
    const reason = new Error("cancelled");
    const cancelled = async (code: (typeof ends)[0]) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort(reason);
      }, 10);
      const { query } = await scenario(
        [lotun("Given", "a {word} step", code)],
        { signal: controller.signal, timeouts: { step: 1000 } },
      );
      expect(statusesOf(query)).toEqual(["SKIPPED", "SKIPPED", "SKIPPED"]);
      const [first, ...later] = allOf(query);
      expect(first).toMatchObject({ value: reason, stopped: "cancelled" });
      expect(later.every(({ stopped }) => stopped === "cancelled")).toBe(true);
      return later.map(({ value }) => value);
    };
    const [done, skipped, failed, itsReason, wrapped, nothing, late] =
      await ends.reduce<Promise<unknown[][]>>(
        async (before, code) => [...(await before), await cancelled(code)],
        Promise.resolve([]),
      );
    expect(done).toEqual([]);
    expect(skipped).toEqual([new Error("scenario skipped")]);
    expect(failed).toEqual([own]);
    expect(itsReason).toEqual([]);
    expect(wrapped).toEqual([new Error("aborted", { cause: reason })]);
    expect(nothing).toEqual([undefined]);
    expect(late?.map(timeoutOf)).toEqual([["step", 1000, "Step"]]);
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
      ).runScenario({
        gherkinDocument: feature.document,
        pickle,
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
    "in %s: the reason, then its timeout if it goes on; nothing else runs but what cleans up",
    async ([at, ran]) => {
      for (const milliseconds of [50, 2000]) {
        const { order, failures, success } = await cancelledAt(
          at,
          milliseconds,
        );
        // A World that wasn't made: no hook gets it.
        const cleanup = at === "World" ? [] : afters;
        expect(order).toEqual([...ran, ...cleanup]);
        expect(failures[0]).toBe(reason);
        expect(failures).toHaveLength(1);
        expect(success).toBe(false);
      }
    },
  );

  test("the step running is skipped, ended in time or not, as the rest is", async () => {
    for (const milliseconds of [50, 2000]) {
      const { query } = await cancelledAt("step 1", milliseconds);
      expect(statusesOf(query).slice(3, 6)).toEqual([
        "SKIPPED",
        "SKIPPED",
        "SKIPPED",
      ]);
    }
    const last = await cancelledAt("step 3", 50);
    expect([last.order, last.failures]).toEqual([all, [reason]]);
  });

  test("with nothing running: the next to run is stopped by the reason, its code not called", async () => {
    const controller = new AbortController();
    const called = vi.fn();
    const { query } = await scenario(
      [
        lotun("Before", () => {
          controller.abort(reason);
        }),
        ...steps(called),
      ],
      { signal: controller.signal },
    );
    expect(statusesOf(query)).toEqual([
      "PASSED",
      "SKIPPED",
      "SKIPPED",
      "SKIPPED",
    ]);
    expect(failuresOf(query)).toEqual([reason]);
    expect(called).not.toHaveBeenCalled();
  });

  test("with nothing left to run but what cleans up: the scenario passed; what cleans up isn't stopped, but by its own limit", async () => {
    for (const at of ["AfterStep 3", "After 1", "After 2"]) {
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
      ]).runScenario({
        gherkinDocument: feature.document,
        pickle,
        signal: controller.signal,
        around: ({ kind }, run) =>
          kind === "Step" ? new Promise(() => {}) : run(),
      }),
    );
    expect(failuresOf(paused.query)).toEqual([reason]);
    expect(called.mock.calls).toEqual([["After"]]);
  });
});

describe("the host's own code (`runHostCode`)", () => {
  const reason = new Error("cancelled");
  const run = (
    code: (signal: AbortSignal) => unknown,
    control?: Omit<ScenarioControl, "around">,
  ) =>
    settled(
      runtimeOf([])
        .runHostCode({ name: "Story", code, ...control })
        .then(
          (value) => ({ value }),
          (error: unknown) => ({ error }),
        ),
    );
  /** Its timeout's message, and which limit it was. */
  const lateOf = (outcome: Awaited<ReturnType<typeof run>>) => {
    const error = "error" in outcome ? outcome.error : undefined;
    return [(error as Error | undefined)?.message, ...timeoutOf(error)];
  };

  test("gives what it returns, throws what it throws", async () => {
    expect(await run(() => Promise.resolve("loaded"))).toEqual({
      value: "loaded",
    });
    const error = new Error("no server");
    expect(await run(() => Promise.reject(error))).toEqual({ error });
  });

  test("its limit a hook's, else the scenario's, named by the host; code that blocks past it too", async () => {
    const timeouts = { hook: 50, scenario: 100 };
    expect(lateOf(await run(takes(200), { timeouts }))).toEqual([
      "Story timed out in 50ms",
      ...["hook", 50, "Host"],
    ]);
    expect(
      lateOf(await run(takes(200), { timeouts: { scenario: 100 } })),
    ).toEqual(["Story timed out in 100ms", "scenario", 100, "Host"]);
    const blocking = await settled(
      createRuntime({
        calls: [],
        conventions: presetConventions(),
        settings: pluginSettings(),
        environment: environment(),
      })
        .runHostCode({ name: "Story", code: blocks(60), timeouts })
        .catch((error: unknown) => error),
    );
    expect(timeoutOf(blocking)).toEqual(["hook", 50, "Host"]);
  });

  test("cancelled: told by its signal, waited for within its limit; the cancel's reason, however it ends", async () => {
    const cancelled = async (code: () => Promise<unknown>) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort(reason);
      }, 10);
      let told: unknown;
      let ended = false;
      const outcome = await run(
        async (signal) => {
          signal.addEventListener("abort", () => {
            told = signal.reason;
          });
          await code().finally(() => {
            ended = true;
          });
        },
        { signal: controller.signal, timeouts: { hook: 50 } },
      );
      return { outcome, told, ended };
    };
    expect(await cancelled(takes(30))).toEqual({
      outcome: { error: reason },
      told: reason,
      ended: true,
    });
    const own = new Error("own");
    expect(
      await cancelled(() => takes(30)().then(() => Promise.reject(own))),
    ).toMatchObject({ outcome: { error: reason }, ended: true });
    expect((await cancelled(takes(200))).outcome).toEqual({ error: reason });
  });

  test("cancelled before: never called", async () => {
    const code = vi.fn();
    expect(await run(code, { signal: AbortSignal.abort(reason) })).toEqual({
      error: reason,
    });
    expect(code).not.toHaveBeenCalled();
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

  test("the BeforeAll hook running is stopped by the reason, ended in time or not, its run no success; the rest skipped, the AfterAll hooks run", async () => {
    for (const milliseconds of [50, 2000]) {
      const { order, beforeAll, afterAll } = await cancelledAt(
        "BeforeAll 1",
        milliseconds,
      );
      expect(order).toEqual(["Context", "BeforeAll 1", ...afters]);
      expect(beforeAll.success).toBe(false);
      expect(statusesOf(beforeAll.query)).toEqual([
        "SKIPPED",
        "SKIPPED",
        "SKIPPED",
      ]);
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

  test("its After hooks are After hooks: they run after a failed Before hook, given the result, within their own limit (`afterHook`), whatever the cancel", async () => {
    const order: unknown[] = [];
    const failure = new Error("no");
    const controller = new AbortController();
    const { query } = await settled(
      runtimeOf([
        lotun("Before", () => {
          controller.abort(new Error("cancelled"));
          throw failure;
        }),
        lotun("After", ({ result }: { result: { status: string } }) => {
          order.push(result.status);
        }),
      ]).runScenario({
        gherkinDocument: empty.document,
        pickle,
        signal: controller.signal,
        moreAttemptsRemaining: true,
        timeouts: { hook: 100, afterHook: 200 },
        beforeDefinitionStart: ({ definition, timeout }) => {
          order.push([definition.kind, timeout]);
        },
      }),
    );
    expect(order).toEqual([["Before", 100], ["After", 200], "FAILED"]);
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
            lotun(
              "Given",
              "a {word} step",
              ({ scenario }: { scenario: InvocationScenario }) => {
                order.push("step");
                scenario.skip();
              },
            ),
          ],
          conventions: presetConventions(),
          settings: createPreset(name).settings,
        });
        const runs = [
          await settled(runtime.beforeAll()),
          await settled(
            runtime.runScenario({ gherkinDocument: feature.document, pickle }),
          ),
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
        expect(ran).toContain("After 1");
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
      ).runScenario({ gherkinDocument: feature.document, pickle }),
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
    const run = await settled(
      runtime.runScenario({ gherkinDocument: feature.document, pickle }),
    );
    expect(statusesOf(run.query).slice(-2)).toEqual(["FAILED", "SKIPPED"]);
  });
});
