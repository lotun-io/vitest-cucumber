import { expect, test } from "vitest";
import { runOptionsOf } from "../runOptions.ts";

test("no option: the defaults", () => {
  const defaults = { workers: undefined, vite: undefined, packed: false };
  expect(runOptionsOf("")).toEqual(defaults);
  expect(runOptionsOf("  ")).toEqual(defaults);
});

test("each option, in any order, `=` or a space before its value", () => {
  expect(runOptionsOf("--packed --workers 1  --vite=6")).toEqual({
    workers: 1,
    vite: "6",
    packed: true,
  });
});

test.for([
  ["--vit 6", "Unknown option '--vit'"],
  ["--vite", "'--vite <value>' argument missing"],
  ["--vite 8", '--vite is 6 or 7, not "8"'],
  ["--workers 0", '--workers is a number from 1, not "0"'],
  ["--workers all", '--workers is a number from 1, not "all"'],
  ["packed", "Unexpected argument 'packed'"],
] as const)(
  "a wrong one is an error naming the options: %s",
  ([text, reason]) => {
    const run = () => runOptionsOf(text);
    expect(run).toThrow(`E2E="${text}": `);
    expect(run).toThrow(reason);
    expect(run).toThrow("--workers <number>");
  },
);
