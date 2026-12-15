import { parseStacktrace } from "@vitest/utils/source-map";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { framesOf, withHeader } from "../stackFrames.ts";

const v8 = [
  "AssertionError: expected 1 to be 2",
  "  a second line",
  "    at Then (/project/features/steps.ts:9:3)",
  "    at run (/project/node_modules/runner.js:1:1)",
].join("\n");

const firefox = [
  "Then@http://localhost/features/steps.ts:9:3",
  "eval@[native code]",
  "@http://localhost/node_modules/runner.js:1:1",
  "",
].join("\n");

test("the runtime's copy is the plugin's", () => {
  const read = (file: string) =>
    readFileSync(new URL(file, import.meta.url), "utf8");
  expect(
    read("../../../packages/cucumber-runtime/src/utils/stackFrames.ts"),
  ).toBe(read("../stackFrames.ts"));
});

test("a V8 stack: its header, then its lines from the first frame on", () => {
  expect(framesOf(v8)).toEqual({
    v8: true,
    header: ["AssertionError: expected 1 to be 2", "  a second line"],
    frames: [
      "    at Then (/project/features/steps.ts:9:3)",
      "    at run (/project/node_modules/runner.js:1:1)",
    ],
  });
});

test("a Firefox or Safari stack: the lines Vitest reads as frames, as Vitest reads them", () => {
  const { v8: isV8, frames } = framesOf(firefox);
  expect(isV8).toBe(false);
  expect(frames).toEqual([
    "Then@http://localhost/features/steps.ts:9:3",
    "@http://localhost/node_modules/runner.js:1:1",
  ]);
  expect(frames).toHaveLength(
    parseStacktrace(firefox, { ignoreStackEntries: [] }).length,
  );
});

test("no frame: an `@` without a location isn't one", () => {
  expect(framesOf("Error: mail a@b.c").frames).toEqual([]);
  expect(framesOf("").frames).toEqual([]);
});

test("a header of one's own: over a V8 stack's frames, none on a Firefox or Safari stack, kept as it is", () => {
  expect(withHeader(v8, "Error: the step failed")).toBe(
    [
      "Error: the step failed",
      "    at Then (/project/features/steps.ts:9:3)",
      "    at run (/project/node_modules/runner.js:1:1)",
    ].join("\n"),
  );
  expect(withHeader("Error\n    at Given (/p/s.ts:1:1)", "Error: x")).toBe(
    "Error: x\n    at Given (/p/s.ts:1:1)",
  );
  expect(withHeader(firefox, "Error: the step failed")).toBe(firefox);
  expect(withHeader("", "Error: x")).toBe("");
});
