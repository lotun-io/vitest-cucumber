import { expect, test } from "vitest";
import {
  errorList,
  isPluginError,
  placeError,
  pluginError,
  pluginErrors,
} from "../errors.ts";

const report =
  "(a bug in @lotun/vitest-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)";
const callStack = [
  "Error",
  "    at features/support/steps.ts:7:1",
  "    at features/support/index.ts:2:1",
].join("\n");

test("the plugin's error: its message prefixed, its frames where it's made, its cause", () => {
  const cause = new Error("why");
  const error = pluginError("something", { cause });
  expect(error.message).toBe("[@lotun/vitest-cucumber] something");
  expect(error.stack).toContain("errors.test.ts");
  expect(error.cause).toBe(cause);
});

test("a message's other lines indented under its sentence; a bug's link after the sentence", () => {
  expect(
    pluginError("Before can't be defined\nInvalid tags expression").message,
  ).toBe(
    [
      "[@lotun/vitest-cucumber] Before can't be defined",
      "  Invalid tags expression",
    ].join("\n"),
  );
  expect(
    pluginError("a step broke\nits reason", { internal: true }).message,
  ).toBe(
    [`[@lotun/vitest-cucumber] a step broke ${report}`, "  its reason"].join(
      "\n",
    ),
  );
});

test("a package's error built on the plugin: its name the prefix, a bug's its own; the plugin's kind, not a bug", () => {
  const owner = "@lotun/storybook-cucumber";
  const error = pluginError("feature file can't be linked to stories", {
    owner,
  });
  expect(error.message).toBe(
    "[@lotun/storybook-cucumber] feature file can't be linked to stories",
  );
  expect(pluginError("a story broke", { internal: true, owner }).message).toBe(
    "[@lotun/storybook-cucumber] a story broke (a bug in @lotun/storybook-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)",
  );
  expect([isPluginError(error), isPluginError(pluginError("x"))]).toEqual([
    true,
    true,
  ]);
  expect([
    isPluginError(new Error("[vitest] x")),
    isPluginError(new Error("[@lotun/vitest-cucumber]x")),
  ]).toEqual([false, false]);
});

test("a call's stack: its frames the call's, under the error's own first line", () => {
  const error = pluginError("Given can only be called while …", {
    stack: callStack,
  });
  expect(error.stack).toBe(
    [
      "Error: [@lotun/vitest-cucumber] Given can only be called while …",
      "    at features/support/steps.ts:7:1",
      "    at features/support/index.ts:2:1",
    ].join("\n"),
  );
  expect(pluginError("nowhere", { stack: "" }).stack).toBe("");
});

test("a Firefox or Safari call's stack: its frames as they are, no header (such a stack has none)", () => {
  const error = pluginError("Given can only be called while …", {
    stack: [
      "record@http://localhost:63315/src/worker/support/recording.ts:60:5",
      "@http://localhost:63315/features/support/steps.ts:7:1",
    ].join("\n"),
  });
  expect(error.stack).toBe(
    [
      "record@http://localhost:63315/src/worker/support/recording.ts:60:5",
      "@http://localhost:63315/features/support/steps.ts:7:1",
    ].join("\n"),
  );
});

test("an error at a position: its one frame, parsed (`stacks`) and as text", () => {
  const error = pluginError("a tag Vitest can't take", {
    position: { file: "/project/a.feature", line: 3, column: 3 },
  });
  expect(error.stack).toBe(
    "Error: [@lotun/vitest-cucumber] a tag Vitest can't take\n    at /project/a.feature:3:3",
  );
  expect(Reflect.get(error, "stacks")).toEqual([
    { method: "", file: "/project/a.feature", line: 3, column: 3 },
  ]);
});

test("a place with a cause: a reason someone else wrote", () => {
  const cause = new Error("cucumber's");
  expect(
    placeError({ what: "Given can't be defined", stack: "", cause }).cause,
  ).toBe(cause);
});

test("a bug: its message asks to report it", () => {
  expect(
    pluginError("no scenario at a.feature:3", { internal: true }).message,
  ).toBe(`[@lotun/vitest-cucumber] no scenario at a.feature:3 ${report}`);
});

test("a place at a call: its message what's there, its frames the call's recorded stack", () => {
  const error = placeError({ what: "defineSupport().world", stack: callStack });
  expect(error.message).toBe("defineSupport().world");
  expect(error.stack).toBe(
    [
      "Error: defineSupport().world",
      "    at features/support/steps.ts:7:1",
      "    at features/support/index.ts:2:1",
    ].join("\n"),
  );
  expect("stacks" in error).toBe(false);
});

test("a place at a call in Firefox or Safari: its frames as they are", () => {
  const stack = "@http://localhost:63315/features/support/steps.ts:7:1";
  expect(placeError({ what: "Given", stack }).stack).toBe(stack);
});

test("a place at a position: its one frame parsed (`stacks`, read by Vitest as it is) and as text", () => {
  const error = placeError({
    what: 'Given the "Primary" story',
    position: { file: "/project/features/cart.feature", line: 5, column: 5 },
  });
  expect(error.message).toBe('Given the "Primary" story');
  expect(error.stack).toBe(
    [
      'Error: Given the "Primary" story',
      "    at /project/features/cart.feature:5:5",
    ].join("\n"),
  );
  expect(Reflect.get(error, "stacks")).toEqual([
    { method: "", file: "/project/features/cart.feature", line: 5, column: 5 },
  ]);
});

test("a list: an AggregateError, the prefix on it alone, its members as they are, no frames of its own", () => {
  const members = [
    placeError({ what: "defineSupport().world", stack: callStack }),
    placeError({ what: "setWorldConstructor", stack: callStack }),
  ];
  const error = pluginErrors("the World has two makers, keep one", members);
  expect(error).toBeInstanceOf(AggregateError);
  expect(error.message).toBe(
    "[@lotun/vitest-cucumber] the World has two makers, keep one",
  );
  expect(error.errors).toEqual(members);
  expect(error.errors[0]).toBe(members[0]);
  expect(error.stack).toBe("");
  expect(isPluginError(error)).toBe(true);
});

test("a list of one is a list; a list in a list has no prefix; a package's list its name", () => {
  const step = placeError({
    what: 'Given the "Primary" story',
    position: { file: "/project/features/cart.feature", line: 5, column: 5 },
  });
  const nested = errorList(
    'the step "the "Primary" story" matches 2 Storybook steps',
    [step],
  );
  expect(nested.message).toBe(
    'the step "the "Primary" story" matches 2 Storybook steps',
  );
  expect(nested.stack).toBe("");
  const error = pluginErrors(
    "feature file can't be linked to stories",
    [nested],
    {
      owner: "@lotun/storybook-cucumber",
    },
  );
  expect(error.message).toBe(
    "[@lotun/storybook-cucumber] feature file can't be linked to stories",
  );
  expect(error.errors).toEqual([nested]);
});
