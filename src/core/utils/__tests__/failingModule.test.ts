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

test("Vitest's printer as the default reporter prints: the project's, Vitest's copy of the error, a code frame", async () => {
  const { vitest, calls } = fakeVitest("Error: boom\n");
  const cause = Object.assign(new Error("why"), { code: "ENOENT" });
  const error = new TypeError("boom", { cause });
  await vitestPrinter(vitest, project)(error);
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

test("the original isn't changed by Vitest's printer (it renames each cause it prints)", async () => {
  const vitest = {
    logger: {
      formatError: (printed: { cause: { name: string } }) => {
        printed.cause.name = `Caused by: ${printed.cause.name}`;
        return { output: "" };
      },
    },
  } as unknown as Vitest;
  const cause = new Error("why");
  await vitestPrinter(vitest, project)(new Error("boom", { cause }));
  expect(cause.name).toBe("Error");
});

test("the printed text: no colors, its first line's name left out, its end trimmed", async () => {
  const { vitest } = fakeVitest(
    "\u001b[31mTypeError\u001b[39m: boom\nCaused by: Error: why\n ❯ src/a.ts:1:2\n\n",
  );
  expect(await vitestPrinter(vitest, project)(new TypeError("boom"))).toBe(
    "boom\nCaused by: Error: why\n ❯ src/a.ts:1:2",
  );
});

test("an AggregateError cause: Vitest prints the chain down to it, then each member without a code frame, under `Caused by errors:`", async () => {
  const calls: { error: unknown; showCodeFrame: boolean }[] = [];
  const vitest = {
    logger: {
      formatError: (
        error: { name: string; message: string; cause?: unknown },
        { showCodeFrame }: { showCodeFrame: boolean },
      ) => {
        calls.push({ error, showCodeFrame });
        const cause = error.cause as
          { name: string; message: string } | undefined;
        return {
          output: `${error.name}: ${error.message}${cause ? `\n\nCaused by: ${cause.name}: ${cause.message}` : ""}\n`,
        };
      },
    },
  } as unknown as Vitest;
  const error = new Error("the support files can't be listed", {
    cause: new AggregateError(
      [new Error("EACCES: features/a"), new Error("EACCES: features/b")],
      "two folders failed",
    ),
  });
  expect(await vitestPrinter(vitest, project)(error)).toBe(
    [
      "the support files can't be listed",
      "",
      "Caused by: AggregateError: two folders failed",
      "",
      "Caused by errors:",
      "  Error: EACCES: features/a",
      "",
      "  Error: EACCES: features/b",
    ].join("\n"),
  );
  expect(calls.map(({ showCodeFrame }) => showCodeFrame)).toEqual([
    true,
    false,
    false,
  ]);
  expect(calls[0]?.error).not.toHaveProperty("cause.errors");
});

test("a cyclic cause: Vitest gets the chain cut, the repeated error its header and `[Circular]`", async () => {
  const { vitest, calls } = fakeVitest("Error: boom\n");
  const error = new Error("boom");
  error.cause = new Error("why", { cause: error });
  await vitestPrinter(vitest, project)(error);
  expect(calls[0]?.error).toMatchObject({
    message: "boom",
    cause: { message: "why", cause: "Error: boom [Circular]" },
  });
});

test("the failing module: a suite throwing the error made again, its text, its name, no stack", async () => {
  const code = await failingSuiteCode(new RangeError("too deep"), (error) =>
    Promise.resolve(`printed: ${(error as Error).message}`),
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
