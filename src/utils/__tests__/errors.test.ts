import { RuntimeError } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import {
  fromRuntime,
  isPluginError,
  pluginError,
  shownError,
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

test("a reason under the sentence (a parser's, cucumber's): its lines indented as places are; a bug's link after the sentence", () => {
  expect(
    pluginError(
      "Before can't be defined\nInvalid tags expression: unexpected end",
      {
        at: [{ place: "features/steps.ts:6", what: "Before" }],
      },
    ).message,
  ).toBe(
    [
      "[@lotun/vitest-cucumber] Before can't be defined",
      "  Invalid tags expression: unexpected end",
      "  features/steps.ts:6 # Before",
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

test("places: each on a line of its own under the sentence, labelled, the labels aligned; no frames", () => {
  const error = pluginError("the World has two makers, keep one", {
    at: [
      { place: "features/support/world.ts:4", what: "world" },
      { place: "features/support/cucumber.ts:7", what: "setWorldConstructor" },
      { place: "features/cart.feature:5" },
    ],
  });
  expect(error.message).toBe(
    [
      "[@lotun/vitest-cucumber] the World has two makers, keep one",
      "  features/support/world.ts:4    # defineSupport's world",
      "  features/support/cucumber.ts:7 # setWorldConstructor",
      "  features/cart.feature:5",
    ].join("\n"),
  );
  expect(error.stack).toBe("");
});

test("a bug: its message asks to report it", () => {
  expect(
    pluginError("no scenario at a.feature:3", { internal: true }).message,
  ).toBe(`[@lotun/vitest-cucumber] no scenario at a.feature:3 ${report}`);
});

test("the runtime's error at a call: the call's frames, its places then not written", () => {
  const error = fromRuntime(
    new RuntimeError("Given's second argument should be its code", {
      at: [{ place: "features/support/steps.ts:7", what: "Given" }],
      callStack,
    }),
  );
  expect(error.message).toBe(
    "[@lotun/vitest-cucumber] Given's second argument should be its code",
  );
  expect(error.stack?.split("\n").slice(1)).toEqual([
    "    at features/support/steps.ts:7:1",
    "    at features/support/index.ts:2:1",
  ]);
});

test("the runtime's error without a call's stack: its places written, no frames, its cause kept", () => {
  const cause = new Error("cucumber's");
  const error = fromRuntime(
    new RuntimeError("the World has two makers, keep one", {
      at: [
        { place: "features/support/world.ts:4", what: "world" },
        {
          place: "features/support/cucumber.ts:7",
          what: "setWorldConstructor",
        },
      ],
      cause,
    }),
  );
  expect(error.message).toBe(
    [
      "[@lotun/vitest-cucumber] the World has two makers, keep one",
      "  features/support/world.ts:4    # defineSupport's world",
      "  features/support/cucumber.ts:7 # setWorldConstructor",
    ].join("\n"),
  );
  expect(error.stack).toBe("");
  expect(error.cause).toBe(cause);
});

test("the runtime's bug: the report's link, the runtime's own frames", () => {
  const bug = new RuntimeError("no test case for the scenario", {
    kind: "internal",
  });
  const error = fromRuntime(bug);
  expect(error.message).toBe(
    `[@lotun/vitest-cucumber] no test case for the scenario ${report}`,
  );
  expect(error.stack).toContain("errors.test.ts");
  expect(error.stack?.split("\n")[0]).toBe(`Error: ${error.message}`);
});

test("shown: a runtime's error the plugin's, anything else as it is", () => {
  const user = new Error("the user's");
  expect(shownError(user)).toBe(user);
  expect(shownError("a value")).toBe("a value");
  expect((shownError(new RuntimeError("refused")) as Error).message).toBe(
    "[@lotun/vitest-cucumber] refused",
  );
});
