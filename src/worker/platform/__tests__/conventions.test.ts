// The plugin's overrides of the runtime's conventions (`../conventions.ts`), as `../loadRuntime.ts`
// makes a runtime with them: cucumber's settings calls the plugin doesn't take, each checked as
// cucumber's convention checks it (a wrong one still the runtime's error, its frames the call's
// recorded stack), then ignored and warned about in the plugin's words.
import { createRuntime, type SupportCall } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { shownError } from "../../errors/shownError.ts";
import { conventionOverridesOf } from "../conventions.ts";

const stack = "Error\n    at /project/features/support/steps.ts:3:1";

const call = (
  method: string,
  args: unknown[],
  convention = "@cucumber/cucumber",
): SupportCall => ({ method, args, convention, stack });

/** A runtime of `calls` with the plugin's overrides, and the warnings given as it's made. */
const made = (calls: SupportCall[]) => {
  const warnings: string[] = [];
  const runtime = createRuntime({
    calls,
    conventionOverrides: conventionOverridesOf((message) => {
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
    "setDefaultTimeout is ignored, set Vitest's testTimeout and hookTimeout instead",
  ],
  [
    call("setWorldConstructor", [Date]),
    "setWorldConstructor is ignored, make the World with defineSupport's world function instead",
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
  // No override: the plugin's convention's settings have no coordinator, the runtime's words.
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

test("an ignored call sets nothing: the World `defineSupport`'s, no default timeout", async () => {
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
  const run = await runtime.runScenario(gherkin.document, pickle);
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
      conventionOverrides: conventionOverridesOf((message) => {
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
