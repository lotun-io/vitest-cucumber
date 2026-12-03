import { expect, test } from "vitest";
import type { TestProject, Vitest } from "vitest/node";
import { failingSuiteCode, vitestPrinter } from "../failingModule.ts";

/** A Vitest whose printer gives back `output` and records what it was given. */
const fakeVitest = (output: string) => {
  const calls: { error: unknown; options: unknown }[] = [];
  const vitest = {
    logger: {
      formatError: (error: unknown, options: unknown) => {
        calls.push({ error, options });
        return { output };
      },
    },
  } as unknown as Vitest;
  return { vitest, calls };
};
const project = {} as TestProject;

test("Vitest's printer as the default reporter prints: the project's, Vitest's copy of the error, a code frame", () => {
  const { vitest, calls } = fakeVitest("Error: boom\n");
  const cause = Object.assign(new Error("why"), { code: "ENOENT" });
  const error = new TypeError("boom", { cause });
  vitestPrinter(vitest, project)(error);
  const [call] = calls;
  expect(call?.options).toEqual({
    project,
    verbose: false,
    showCodeFrame: true,
  });
  // A copy (the worker's serializer's), its fields and cause kept.
  expect(call?.error).not.toBe(error);
  expect(call?.error).toMatchObject({
    name: "TypeError",
    message: "boom",
    cause: { name: "Error", message: "why", code: "ENOENT" },
  });
  expect((call?.error as { cause: unknown }).cause).not.toBe(cause);
});

test("the original isn't changed by Vitest's printer (it renames each cause it prints)", () => {
  const vitest = {
    logger: {
      formatError: (printed: { cause: { name: string } }) => {
        printed.cause.name = `Caused by: ${printed.cause.name}`;
        return { output: "" };
      },
    },
  } as unknown as Vitest;
  const cause = new Error("why");
  vitestPrinter(vitest, project)(new Error("boom", { cause }));
  expect(cause.name).toBe("Error");
});

test("the printed text: no colors, its first line's name left out, its end trimmed", () => {
  const { vitest } = fakeVitest(
    "\u001b[31mTypeError\u001b[39m: boom\nCaused by: Error: why\n ❯ src/a.ts:1:2\n\n",
  );
  expect(vitestPrinter(vitest, project)(new TypeError("boom"))).toBe(
    "boom\nCaused by: Error: why\n ❯ src/a.ts:1:2",
  );
});

test("the failing module: a suite throwing the error made again, its text, its name, no stack", () => {
  const code = failingSuiteCode(
    new RangeError("too deep"),
    (error) => `printed: ${(error as Error).message}`,
  );
  expect(code).toBe(
    [
      `import { describe } from "vitest";`,
      `describe("feature", () => {`,
      `  throw Object.assign(new Error("printed: too deep"), { name: "RangeError", stack: "" });`,
      "});",
    ].join("\n"),
  );
});
