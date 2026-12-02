import { expect, test } from "vitest";
import {
  locatedError,
  locatedErrors,
  pluginError,
  quietError,
  unsupportedError,
} from "../errors.ts";

test("a plugin error: its message prefixed, its stack, its cause", () => {
  const cause = new Error("why");
  const error = pluginError("something", { cause });
  expect(error.message).toBe("[@lotun/vitest-cucumber] something");
  expect(error.stack).toContain("errors.test.ts");
  expect(error.cause).toBe(cause);
});

test("quiet (a user's or environment's error): no stack", () => {
  const error = pluginError("something", { quiet: true });
  expect(error.stack).toBe("");
  expect(quietError("plain").stack).toBe("");
});

test("internal (a bug of the plugin's): its stack, its message asking to report it", () => {
  const error = pluginError("something", { internal: true, quiet: true });
  expect(error.message).toBe(
    "[@lotun/vitest-cucumber] something (a bug in @lotun/vitest-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)",
  );
  expect(error.stack).toContain("errors.test.ts");
});

test("unsupported: the user's call keeps its stack", () => {
  const error = unsupportedError("setDefaultTimeout");
  expect(error.message).toBe(
    "[@lotun/vitest-cucumber] setDefaultTimeout isn't supported in a browser page",
  );
  expect(error.stack).toContain("errors.test.ts");
});

test("located: its message, then each place on a line of its own, indented; no stack", () => {
  const error = locatedError(
    "Given can't be defined (missing a closing brace)",
    ["features/steps.ts:3", "features/more.ts:7"],
  );
  expect(error.message).toBe(
    "[@lotun/vitest-cucumber] Given can't be defined (missing a closing brace)\n  features/steps.ts:3\n  features/more.ts:7",
  );
  expect(error.stack).toBe("");
  expect(locatedError("nowhere", []).message).toBe(
    "[@lotun/vitest-cucumber] nowhere",
  );
});

test("several located: each under the header as an item, its places under it; one written twice listed once", () => {
  const item = { message: "a step", at: ["steps.ts:1"] };
  const error = locatedErrors("feature file can't be linked to stories", [
    item,
    { message: "another", at: ["steps.ts:2", "a.feature:4"] },
    { ...item },
  ]);
  expect(error.message).toBe(
    [
      "[@lotun/vitest-cucumber] feature file can't be linked to stories",
      "  - a step",
      "    steps.ts:1",
      "  - another",
      "    steps.ts:2",
      "    a.feature:4",
    ].join("\n"),
  );
  expect(error.stack).toBe("");
});
