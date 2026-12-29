// The plugin's conventions and settings (`../conventions.ts`), as `../loadRuntime.ts` makes a
// runtime with them: cucumber's settings calls the plugin doesn't take, each checked by cucumber's
// own reader (a wrong one still the runtime's error, its frames the call's recorded stack), then
// ignored and warned about in the plugin's words; and a host's own change of them.
import { createRuntime, type SupportCall } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { shownError } from "../../errors/shownError.ts";
import { pluginRuntimeOptions } from "../conventions.ts";

const stack = "Error\n    at /project/features/support/steps.ts:3:1";

const call = (
  method: string,
  args: unknown[],
  convention = "@cucumber/cucumber",
): SupportCall => ({ method, args, convention, stack });

/** A runtime of `calls` as the plugin makes one, and the warnings given as it's made. */
const made = (calls: SupportCall[]) => {
  const warnings: string[] = [];
  const runtime = createRuntime({
    calls,
    ...pluginRuntimeOptions((message) => {
      warnings.push(message);
    }),
  });
  return { runtime, warnings };
};

/** The error a runtime of `calls` is refused with, as the plugin shows it, if it is. */
const refusal = (calls: SupportCall[]) => {
  try {
    made(calls);
  } catch (error) {
    return shownError(error) as Error;
  }
  return undefined;
};

test.for([
  [
    call("setDefaultTimeout", [1000]),
    "setDefaultTimeout is ignored, set defineSupport's .timeouts(), or Vitest's testTimeout and hookTimeout, instead",
  ],
  [
    call("setWorldConstructor", [Date]),
    "setWorldConstructor is ignored, make the World with defineSupport's .world() instead",
  ],
  [
    call("setParallelCanAssign", [() => true]),
    "setParallelCanAssign is ignored, Vitest decides which worker runs each feature file",
  ],
] as const)(
  "a settings call the plugin doesn't take: ignored, warned, %$",
  ([ignored, message]) => {
    expect(
      made([call("Given", ["a step", () => undefined]), ignored]).warnings,
    ).toEqual([message]);
  },
);

test.for([
  [
    call("setDefaultTimeout", ["5s"]),
    "setDefaultTimeout's first argument should be a number of milliseconds",
  ],
  [
    call("setWorldConstructor", [{}]),
    "setWorldConstructor's first argument should be a function",
  ],
  [
    call("setParallelCanAssign", [true]),
    "setParallelCanAssign's first argument should be a function",
  ],
  // Not the plugin's: its settings have no coordinator, the runtime's words.
  [
    call("BeforeAll", [{ on: "COORDINATOR" }, () => undefined]),
    `BeforeAll({ on: "COORDINATOR" }) isn't supported`,
  ],
] as const)(
  "a wrong call is still the runtime's error at the call, %$",
  ([wrong, message]) => {
    const error = refusal([call("Given", ["a step", () => undefined]), wrong]);
    expect(error?.message).toBe(`[@lotun/vitest-cucumber] ${message}`);
    expect(error?.stack).toContain("/project/features/support/steps.ts:3:1");
  },
);

test("an ignored call sets nothing: the World `defineSupport`'s `.world()`'s, no default timeout", async () => {
  const { gherkin } = planOf(
    "Feature: Cart\n\n  Scenario: Paying\n    Given a cart\n",
    "features/cart.feature",
    "en",
  );
  const pickle = gherkin?.pickles[0];
  if (!gherkin || !pickle) {
    throw new Error("no scenario");
  }
  class CucumberWorld {
    readonly kind = "cucumber's";
  }
  const seen: unknown[] = [];
  const { runtime, warnings } = made([
    call(
      "makeWorld",
      [() => ({ kind: "defineSupport's" })],
      "@lotun/vitest-cucumber",
    ),
    call("setWorldConstructor", [CucumberWorld]),
    call("setDefaultTimeout", [1]),
    call("Given", [
      "a cart",
      async function (this: { kind: string }) {
        seen.push(this.kind);
        await new Promise((resolve) => setTimeout(resolve, 20));
      },
    ]),
  ]);
  const run = await runtime.runScenario({
    gherkinDocument: gherkin.document,
    pickle,
  });
  expect(seen).toEqual(["defineSupport's"]);
  expect(run.success).toBe(true);
  expect(warnings).toHaveLength(2);
});

test("the first wrong call in the calls' order, an ignored one before it warned", () => {
  const warnings: string[] = [];
  expect(() =>
    createRuntime({
      calls: [
        call("setParallelCanAssign", [() => true]),
        call("BeforeAll", [{ on: "SOMEWHERE" }, () => undefined]),
      ],
      ...pluginRuntimeOptions((message) => {
        warnings.push(message);
      }),
    }),
  ).toThrow(`BeforeAll's on option should be "WORKER" or "COORDINATOR"`);
  expect(warnings).toHaveLength(1);
});

test("every other call is taken, nothing warned: a worker's run hook, one without options, a definition function wrapper", () => {
  expect(
    made([
      call("BeforeAll", [{ on: "WORKER" }, () => undefined]),
      call("AfterAll", [() => undefined]),
      call("setDefinitionFunctionWrapper", [(fn: unknown) => fn]),
      call("Given", ["a step", () => undefined]),
    ]).warnings,
  ).toEqual([]);
});

test("a host's own change: made of the plugin's conventions (cucumber's ignored settings calls kept), the plugin's settings beside them", () => {
  const stepData = () => ["the host's"];
  const warnings: string[] = [];
  const { conventions, settings } = pluginRuntimeOptions(
    (message) => {
      warnings.push(message);
    },
    (ours) => ({
      ...ours,
      "@cucumber/cucumber": { ...ours["@cucumber/cucumber"], stepData },
    }),
  );
  const cucumber = conventions["@cucumber/cucumber"];
  expect(cucumber.stepData).toBe(stepData);
  expect(
    cucumber.parseArguments.makeWorld("setWorldConstructor", [Date]),
  ).toEqual({});
  expect(warnings).toEqual([
    "setWorldConstructor is ignored, make the World with defineSupport's .world() instead",
  ]);
  expect(settings).toMatchObject({
    timeouts: {},
    coordinator: false,
  });
  expect(settings.makeWorld).toBeUndefined();
});
