// A function's timeout as its test has it (`../timeoutError.ts`, by `../outcome.ts`): the plugin's
// words by the limit that ran out, in both conventions, its frames by what timed out, a pending
// action's among them.
import type {
  RunControl,
  RuntimeError,
  SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import {
  call,
  cucumberCall,
  runtimeOf,
  scenarioRun,
  uri,
} from "../../__tests__/scenarioRun.ts";
import { outcomeOf, type RunOutcome, type ScenarioOf } from "../outcome.ts";
import { waitingFor } from "../timeoutError.ts";

const feature = `Feature: Cart

  Scenario: Paying
    Given a red cart
`;
/** Each call's frame as recorded, `line` its place's. */
const callFrame = (line: number) =>
  `    at Object.call (http://page/steps.ts:${line * 10}:1)`;
const scenario: ScenarioOf = {
  root: "/project",
  uri,
  colors: false,
  callFrames: new Map(
    [1, 2].map((line) => [`features/steps.ts:${line}`, callFrame(line)]),
  ),
};
const hangs = () => new Promise(() => undefined);
const passes = () => undefined;
const step = call("Given", 1, "a {word} cart", passes);
const line = "    at /project/features/cart.feature:4:5";
const hookAdvice =
  'If this is a long-running hook, give it a timeout option or configure it globally with "hookTimeout".';
const scenarioAdvice =
  'If this is a long-running scenario, give it a tag with a timeout or configure it globally with "testTimeout".';

/** The one error's stack, its lines. */
const stackOf = (outcome: RunOutcome) => {
  if (!("failures" in outcome) || outcome.failures.length !== 1) {
    throw new Error(`not one failure: ${JSON.stringify(outcome)}`);
  }
  const [failure] = outcome.failures;
  // Its frames are its own: none for the host to add.
  expect(failure?.frame).toBeUndefined();
  const error = failure?.value as Error;
  expect(error.name).toBe("Error");
  expect(error.cause).toBeUndefined();
  return error.stack?.split("\n");
};
const run = async (calls: SupportCall[], control: RunControl) =>
  stackOf(outcomeOf(await scenarioRun(feature, calls, {}, control), scenario));

test("a hook's: at its definition; a World's maker's too", async () => {
  for (const method of ["Before", "After", "makeWorld"]) {
    expect(
      await run([step, call(method, 2, hangs)], { timeouts: { hook: 5 } }),
    ).toEqual(["Error: Hook timed out in 5ms.", hookAdvice, callFrame(2)]);
  }
});

test("what runs for a Gherkin step (a step hook, an argument): at its line, then its definition", async () => {
  const argument = call("defineParameterType", 2, {
    name: "color",
    regexp: /red/,
    transformer: hangs,
  });
  for (const calls of [
    [step, call("BeforeStep", 2, hangs)],
    [step, call("AfterStep", 2, hangs)],
    [argument, call("Given", 1, "a {color} cart", passes)],
  ]) {
    expect(await run(calls, { timeouts: { hook: 5 } })).toEqual([
      "Error: Hook timed out in 5ms.",
      hookAdvice,
      line,
      callFrame(2),
    ]);
    // Without a limit of its own: the scenario's time.
    expect(await run(calls, { timeouts: { scenario: 5 } })).toEqual([
      "Error: Scenario timed out in 5ms.",
      scenarioAdvice,
      line,
      callFrame(2),
    ]);
  }
});

test("a step's own limit, in both conventions; the scenario's time, a step's or a hook's", async () => {
  for (const made of [call, cucumberCall]) {
    expect(
      await run([made("Given", 1, /^a \w+ cart$/, { timeout: 5 }, hangs)], {}),
    ).toEqual(["Error: Step timed out in 5ms.", line, callFrame(1)]);
  }
  const control = { timeouts: { scenario: 5 } };
  const shown = ["Error: Scenario timed out in 5ms.", scenarioAdvice];
  expect(
    await run([call("Given", 1, "a {word} cart", hangs)], control),
  ).toEqual([...shown, line, callFrame(1)]);
  expect(await run([step, call("Before", 2, hangs)], control)).toEqual([
    ...shown,
    callFrame(2),
  ]);
});

test("a pending action: named, its place after a step's line, a hook's first", async () => {
  const at = "    at click (http://page/steps.ts:21:5)";
  const source = new Error("click");
  source.stack = `Error: click\n${at}`;
  const control: RunControl = {
    timeouts: { hook: 5, step: 5 },
    beforeError: ({ error }) => {
      waitingFor(error as RuntimeError, [{ name: "click", source }]);
      return error;
    },
  };
  expect(
    await run([call("Given", 1, "a {word} cart", hangs)], control),
  ).toEqual([
    "Error: Step timed out in 5ms while waiting for click.",
    line,
    callFrame(1),
    at,
  ]);
  expect(await run([step, call("Before", 2, hangs)], control)).toEqual([
    "Error: Hook timed out in 5ms while waiting for click.",
    hookAdvice,
    at,
    callFrame(2),
  ]);
});

test("a BeforeAll or AfterAll hook's and the context's maker's: at its definition, by the run's places", async () => {
  for (const method of ["BeforeAll", "AfterAll", "makeContext"]) {
    const runtime = runtimeOf([call(method, 2, hangs)]);
    const control = { timeouts: { globalHook: 5 } };
    const before = await runtime.beforeAll(control);
    const outcome = outcomeOf(
      method === "AfterAll" ? await runtime.afterAll(control) : before,
      undefined,
      scenario,
    );
    expect(stackOf(outcome)).toEqual([
      "Error: Hook timed out in 5ms.",
      hookAdvice,
      callFrame(2),
    ]);
  }
});
