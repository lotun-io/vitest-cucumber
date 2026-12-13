// The plugin's overrides of the runtime's conventions (`../conventions.ts`), as `../loadRuntime.ts`
// makes a runtime with them: cucumber's calls the plugin doesn't take, each the plugin's error in its
// words, its frames the call's recorded stack.
import { createRuntime, type SupportCall } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { shownError } from "../../errors/shownError.ts";
import { conventions } from "../conventions.ts";

const stack = "Error\n    at /project/features/support/steps.ts:3:1";

const call = (
  method: string,
  args: unknown[],
  convention = "@cucumber/cucumber",
): SupportCall => ({ method, args, convention, stack });

/** The error a runtime of `calls` is refused with, as the plugin shows it, if it is. */
const refusal = (calls: SupportCall[]) => {
  try {
    createRuntime({ calls, conventions });
  } catch (error) {
    return shownError(error) as Error;
  }
  return undefined;
};

test.for([
  [
    call("setDefaultTimeout", [1000]),
    "setDefaultTimeout isn't supported, set Vitest's testTimeout and hookTimeout instead",
  ],
  [
    call("setWorldConstructor", [Date]),
    "setWorldConstructor isn't supported, make the World with defineSupport's world function instead",
  ],
  [
    call("setParallelCanAssign", [() => true]),
    "setParallelCanAssign isn't supported, Vitest decides which worker runs each feature file",
  ],
  // No override: the plugin's convention's settings have no coordinator, the runtime's words.
  [
    call("BeforeAll", [{ on: "COORDINATOR" }, () => undefined]),
    `BeforeAll({ on: "COORDINATOR" }) isn't supported`,
  ],
  [
    call(
      "AfterAll",
      [{ on: "COORDINATOR" }, () => undefined],
      "@lotun/vitest-cucumber",
    ),
    `AfterAll({ on: "COORDINATOR" }) isn't supported`,
  ],
] as const)(
  "a call the plugin doesn't take: the plugin's error at the call, %$",
  ([refused, message]) => {
    const error = refusal([
      call("Given", ["a step", () => undefined]),
      refused,
    ]);
    expect(error?.message).toBe(`[@lotun/vitest-cucumber] ${message}`);
    expect(error?.stack).toContain("/project/features/support/steps.ts:3:1");
  },
);

test("the first wrong call in the calls' order, a refused one or not", () => {
  expect(
    refusal([
      call("setParallelCanAssign", [() => true]),
      call("setDefaultTimeout", [1000]),
    ])?.message,
  ).toContain("setParallelCanAssign");
  expect(
    refusal([
      call("BeforeAll", [{ on: "SOMEWHERE" }, () => undefined]),
      call("setDefaultTimeout", [1000]),
    ])?.message,
  ).toContain(`BeforeAll's on option should be "WORKER" or "COORDINATOR"`);
});

test("every other call is taken: a worker's run hook, one without options, a definition function wrapper", () => {
  expect(
    refusal([
      call("BeforeAll", [{ on: "WORKER" }, () => undefined]),
      call("AfterAll", [() => undefined]),
      call("setDefinitionFunctionWrapper", [(fn: unknown) => fn]),
      call("Given", ["a step", () => undefined]),
    ]),
  ).toBeUndefined();
});
