import { HookType } from "@cucumber/messages";
import { describe, expect, test } from "vitest";
import { createSupportQuery } from "../../support/supportQuery.ts";
import { createRunQuery } from "../runQuery.ts";

/** Every hook's definition, in `runOf`'s runs. */
const hookSource = { uri: "features/hooks.ts", location: { line: 1 } };

const noTime = { seconds: 0, nanos: 0 };

/** A run's query: a test case of `testSteps`, and a hook of each type in `hooks`, by id (the support code's). */
const runOf = (
  testSteps: { id: string; hookId?: string; pickleStepId?: string }[],
  hooks: Record<string, HookType | undefined> = {},
  names: Record<string, string> = {},
) => {
  const query = createRunQuery({
    support: createSupportQuery(
      Object.entries(hooks).map(([id, type]) => ({
        hook: {
          id,
          ...(type && { type }),
          ...(names[id] && { name: names[id] }),
          sourceReference: hookSource,
        },
      })),
    ),
  });
  query.update({
    testCase: {
      id: "case",
      pickleId: "pickle",
      testRunStartedId: "run",
      testSteps: testSteps.map((step) => ({ ...step })),
    },
  });
  return query;
};

describe("Query.testStepOf: a hook's text, as cucumber's formatters title it, and its definition", () => {
  test("by the hook's type: an After hook in a scenario without steps is an After hook", () => {
    const query = runOf(
      [
        { id: "s1", hookId: "before" },
        { id: "s2", hookId: "after" },
      ],
      { before: HookType.BEFORE_TEST_CASE, after: HookType.AFTER_TEST_CASE },
    );
    expect(query.testStepOf("s1")).toEqual({
      text: "Before",
      sourceReference: hookSource,
    });
    expect(query.testStepOf("s2")).toEqual({
      text: "After",
      sourceReference: hookSource,
    });
  });

  test("a named hook: its name after its kind", () => {
    const query = runOf(
      [{ id: "s1", hookId: "before" }],
      { before: HookType.BEFORE_TEST_CASE },
      { before: "open the shop" },
    );
    expect(query.testStepOf("s1").text).toBe("Before (open the shop)");
  });

  test("a hook without a type (older messages): by its place, around the first step", () => {
    const query = runOf(
      [
        { id: "s1", hookId: "a" },
        { id: "s2", pickleStepId: "step" },
        { id: "s3", hookId: "b" },
      ],
      { a: undefined, b: undefined },
    );
    expect(query.testStepOf("s1").text).toBe("Before");
    expect(query.testStepOf("s3").text).toBe("After");
  });
});

describe("a run's query on the support query (the support code's messages, read once)", () => {
  const sourceReference = { uri: "features/steps.ts", location: { line: 1 } };
  const support = createSupportQuery([
    {
      stepDefinition: {
        id: "def",
        pattern: { source: "a step", type: "CUCUMBER_EXPRESSION" as never },
        sourceReference,
      },
    },
    { hook: { id: "hook", type: HookType.AFTER_TEST_CASE, sourceReference } },
    {
      parameterType: {
        id: "type",
        name: "color",
        regularExpressions: ["red"],
        preferForRegularExpressionMatch: false,
        useForSnippets: true,
      },
    },
  ]);

  test("its definitions, hooks and parameter types are the support query's, not its messages", () => {
    const run = createRunQuery({ support });
    expect(run.stepDefinition("def")?.id).toBe("def");
    expect(run.hook("hook")?.type).toBe(HookType.AFTER_TEST_CASE);
    expect(run.parameterTypes().map(({ name }) => name)).toEqual(["color"]);
    expect(run.envelopes()).toEqual([]);
  });

  test("what the run reads stays the run's: the support query is never written", () => {
    const run = createRunQuery({ support });
    run.update({
      testCase: {
        id: "case",
        pickleId: "pickle",
        testRunStartedId: "run",
        testSteps: [{ id: "s", hookId: "hook" }],
      },
    });
    expect(run.testStepOf("s")).toEqual({ text: "After", sourceReference });
    expect(run.envelopes()).toHaveLength(1);
    expect(support.envelopes()).toHaveLength(3);
  });
});

test("its context is read for its lookups, never its messages (a scenario's pickle, a retry's test case)", () => {
  const testCase = {
    id: "case",
    pickleId: "pickle",
    testRunStartedId: "run",
    testSteps: [{ id: "s", pickleStepId: "ps" }],
  };
  const run = createRunQuery({
    support: createSupportQuery([]),
    context: [
      {
        pickle: {
          id: "pickle",
          uri: "features/a.feature",
          name: "a",
          language: "en",
          astNodeIds: [],
          tags: [],
          steps: [{ id: "ps", text: "a step", astNodeIds: [] }],
        },
      },
      { testCase },
    ],
  });
  run.update({
    testStepFinished: {
      testCaseStartedId: "started",
      testStepId: "s",
      testStepResult: { status: "UNDEFINED" as never, duration: noTime },
      timestamp: noTime,
    },
  });
  expect(run.pickleStepOf("s")?.text).toBe("a step");
  expect(run.undefinedStepTexts()).toEqual(["a step"]);
  expect(run.envelopes().map((envelope) => Object.keys(envelope)[0])).toEqual([
    "testStepFinished",
  ]);
});

test("each result's failures on its record, none without; the run's crash's on `testRunFailures`; the messages as they came", () => {
  const run = createRunQuery({ support: createSupportQuery([]) });
  const failure = { value: new Error("it failed") };
  const crash = { value: new Error("the run crashed") };
  const failed = {
    testStepFinished: {
      testCaseStartedId: "started",
      testStepId: "s1",
      testStepResult: { status: "FAILED" as never, duration: noTime },
      timestamp: noTime,
    },
  };
  run.update(failed, [failure]);
  run.update({
    testRunHookFinished: {
      testRunHookStartedId: "hook",
      result: { status: "PASSED" as never, duration: noTime },
      timestamp: noTime,
    },
  });
  expect(run.testRunFailures()).toEqual([]);
  const finished = {
    testRunFinished: {
      testRunStartedId: "",
      success: false,
      timestamp: noTime,
    },
  };
  run.update(finished, [crash]);
  expect(run.results().map(({ failures }) => failures)).toEqual([
    [failure],
    [],
  ]);
  expect(run.testRunFailures()).toEqual([crash]);
  expect(run.envelopes()).toEqual([
    failed,
    expect.objectContaining({ testRunHookFinished: expect.anything() }),
    finished,
  ]);
  expect(run.envelopes()[0]).toBe(failed);
});
