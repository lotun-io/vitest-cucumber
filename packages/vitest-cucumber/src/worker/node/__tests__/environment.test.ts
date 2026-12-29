// Node mode's uncaught errors (`../environment.ts`): the running call's own fail it; one that a call
// that ended left behind fails no other call, and is given to Vitest's own listener (here, one
// standing in for it: a real one would fail this run).
import { createRuntime } from "@lotun/cucumber-runtime";
import { afterEach, beforeEach, expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { call, cucumberCall, uri } from "../../__tests__/scenarioRun.ts";
import { pluginRuntimeOptions } from "../../platform/conventions.ts";
import { nodeEnvironment } from "../environment.ts";

type Listener = (error: Error) => void;
let vitests: Listener[] = [];
let heard: string[] = [];
/** As Vitest's: an error another listener hears is taken as handled. */
const vitest: Listener = ({ message }) => {
  if (process.listenerCount("uncaughtException") === 1) {
    heard.push(message);
  }
};
beforeEach(() => {
  heard = [];
  vitests = process.listeners("uncaughtException") as Listener[];
  process.removeAllListeners("uncaughtException");
  process.on("uncaughtException", vitest);
});
afterEach(() => {
  process.removeAllListeners("uncaughtException");
  for (const listener of vitests) {
    process.on("uncaughtException", listener);
  }
});

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
const throwsIn = (milliseconds: number, message: string) => {
  setTimeout(() => {
    throw new Error(message);
  }, milliseconds);
};

/** The messages of the failures of a scenario on `calls`. */
const failuresOf = async (
  calls: Parameters<typeof createRuntime>[0]["calls"],
) => {
  const { gherkin } = planOf(
    "Feature: A\n  Scenario: One\n    Given a step\n    And another\n",
    uri,
    "en",
  );
  const [pickle] = gherkin?.pickles ?? [];
  if (!gherkin || !pickle) {
    throw new Error("no scenario");
  }
  const { query } = await createRuntime({
    calls,
    environment: nodeEnvironment,
    ...pluginRuntimeOptions(() => undefined),
  }).runScenario({ gherkinDocument: gherkin.document, pickle });
  return query
    .results()
    .flatMap(({ failures }) =>
      failures.map(({ value }) => (value as Error).message),
    );
};

test("an error the running step's timer throws fails that step, in both conventions", async () => {
  for (const made of [call, cucumberCall]) {
    expect(
      await failuresOf([
        made("Given", 1, "a step", () => {
          throwsIn(1, "its own");
          return wait(50);
        }),
        call("Given", 2, "another", () => undefined),
      ]),
    ).toEqual(["its own"]);
  }
  expect(heard).toEqual([]);
});

test("one an ended step left behind: not the running step's failure, Vitest's to report; the running step's own still fails it", async () => {
  const leaves = call("Given", 1, "a step", () => {
    throwsIn(10, "left behind");
  });
  expect(
    await failuresOf([leaves, call("Given", 2, "another", () => wait(40))]),
  ).toEqual([]);
  expect(heard).toEqual(["left behind"]);
  expect(
    await failuresOf([
      leaves,
      call("Given", 2, "another", () => {
        throwsIn(30, "its own");
        return wait(60);
      }),
    ]),
  ).toEqual(["its own"]);
  expect(heard).toEqual(["left behind", "left behind"]);
  expect(process.listenerCount("uncaughtException")).toBe(1);
});
