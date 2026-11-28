import { expect, test } from "vitest";
import { pluginError } from "../../../utils/errors.ts";
import { errorText } from "../errorText.ts";

test("an error with its stack, then each cause: its stack, or its message if it has none", () => {
  const root = new TypeError("the file is gone");
  const error = pluginError("feature file can't be planned", {
    quiet: true,
    cause: root,
  });
  const text = errorText(error);
  expect(text.split("\n")[0]).toBe(
    "Error: [@lotun/vitest-cucumber] feature file can't be planned",
  );
  expect(text).toContain("\nCaused by: TypeError: the file is gone\n    at ");
});

test("a cause that isn't an error: its text; a circular cause: once", () => {
  expect(errorText(new Error("a", { cause: "b" }))).toMatch(
    /^Error: a\n {4}at [\s\S]*\nCaused by: b$/,
  );
  const first = new Error("first");
  const second = new Error("second", { cause: first });
  first.cause = second;
  expect(errorText(first).match(/Caused by/g)).toHaveLength(1);
});

test("a thrown value that isn't an error: its text", () => {
  expect(errorText("plain")).toBe("plain");
});
