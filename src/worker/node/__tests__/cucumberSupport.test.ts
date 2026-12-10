// Pins what `../cucumberSupport.ts` relies on in cucumber's builder (its fields, how its methods
// write them): a real cucumber's calls recorded in order, each at its line, its state its own again.
import * as cucumber from "@cucumber/cucumber";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { locateCalls } from "../../platform/locate.ts";
import { startRecording, stopRecording } from "../../support/recording.ts";
import { withCucumberSupport } from "../cucumberSupport.ts";
import { nodeHost } from "../host.ts";

const cwd = slash(path.resolve(import.meta.dirname, "../../../.."));
const uri = "src/worker/node/__tests__/cucumberSupport.test.ts";

/** `uri:line` of the line of this file holding `text`. */
const at = (text: string) =>
  `${uri}:${String(
    readFileSync(import.meta.filename, "utf8")
      .split("\n")
      .findIndex((line) => line.includes(text)) + 1,
  )}`;

/** The calls `define` makes, recorded with cucumber's observed, each located as node mode does. */
const recorded = async (define: () => void) => {
  startRecording();
  try {
    await withCucumberSupport(cwd, () => Promise.resolve().then(define));
  } catch (error) {
    stopRecording();
    throw error;
  }
  return locateCalls(stopRecording(), nodeHost.locate(cwd));
};

/** A call's method, its arguments (a function as its name) and its line. */
const shown = ({
  method,
  args,
  convention,
  location,
}: Awaited<ReturnType<typeof recorded>>[number]) => ({
  method,
  args: args.map((arg) => (typeof arg === "function" ? `fn ${arg.name}` : arg)),
  convention,
  at: `${location?.uri}:${String(location?.line)}`,
});

class CartWorld {
  readonly cart: string[] = [];
}
const wrapper = (code: unknown) => code;

test("every method's call recorded as it's made, in order, at its line; parameter types as cucumber built them", async () => {
  const calls = await recorded(() => {
    cucumber.Before(function before() {});
    cucumber.Given("an empty cart", function given() {});
    cucumber.defineParameterType({
      name: "color",
      regexp: /red|blue/,
      transformer: function color(value: string) {
        return value;
      },
    });
    cucumber.When("I add {color}", { timeout: 10 }, function when() {});
    cucumber.After("@slow", function after() {});
    cucumber.BeforeStep(function beforeStep() {});
    cucumber.AfterStep(function afterStep() {});
    cucumber.BeforeAll({ timeout: 5 }, function beforeAll() {});
    cucumber.AfterAll(function afterAll() {});
    cucumber.defineStep("anything", function anything() {});
    cucumber.Then("done", function then() {});
    cucumber.setWorldConstructor(CartWorld);
    cucumber.setDefinitionFunctionWrapper(wrapper);
    cucumber.setDefaultTimeout(1000);
    cucumber.setParallelCanAssign(() => true);
  });
  expect(calls.map(shown)).toEqual([
    {
      method: "Before",
      args: [{}, "fn before"],
      convention: "@cucumber",
      at: at("cucumber.Before(function before"),
    },
    {
      method: "Given",
      args: ["an empty cart", {}, "fn given"],
      convention: "@cucumber",
      at: at('cucumber.Given("an empty cart"'),
    },
    {
      method: "defineParameterType",
      args: [
        {
          name: "color",
          regexp: ["red|blue"],
          transformer: expect.any(Function),
          useForSnippets: true,
          preferForRegexpMatch: false,
        },
      ],
      convention: "@cucumber",
      at: at("cucumber.defineParameterType({"),
    },
    {
      method: "When",
      args: ["I add {color}", { timeout: 10 }, "fn when"],
      convention: "@cucumber",
      at: at('cucumber.When("I add'),
    },
    {
      method: "After",
      args: [{ tags: "@slow" }, "fn after"],
      convention: "@cucumber",
      at: at('cucumber.After("@slow"'),
    },
    {
      method: "BeforeStep",
      args: [{}, "fn beforeStep"],
      convention: "@cucumber",
      at: at("cucumber.BeforeStep("),
    },
    {
      method: "AfterStep",
      args: [{}, "fn afterStep"],
      convention: "@cucumber",
      at: at("cucumber.AfterStep("),
    },
    {
      method: "BeforeAll",
      args: [{ timeout: 5 }, "fn beforeAll"],
      convention: "@cucumber",
      at: at("cucumber.BeforeAll("),
    },
    {
      method: "AfterAll",
      args: [{}, "fn afterAll"],
      convention: "@cucumber",
      at: at("cucumber.AfterAll("),
    },
    {
      method: "defineStep",
      args: ["anything", {}, "fn anything"],
      convention: "@cucumber",
      at: at("cucumber.defineStep("),
    },
    {
      method: "Then",
      args: ["done", {}, "fn then"],
      convention: "@cucumber",
      at: at('cucumber.Then("done"'),
    },
    {
      method: "setWorldConstructor",
      args: ["fn CartWorld"],
      convention: "@cucumber",
      at: at("cucumber.setWorldConstructor("),
    },
    {
      method: "setDefinitionFunctionWrapper",
      args: ["fn wrapper"],
      convention: "@cucumber",
      at: at("cucumber.setDefinitionFunctionWrapper("),
    },
    {
      method: "setDefaultTimeout",
      args: [1000],
      convention: "@cucumber",
      at: at("cucumber.setDefaultTimeout("),
    },
    {
      method: "setParallelCanAssign",
      args: [expect.any(String)],
      convention: "@cucumber",
      at: at("cucumber.setParallelCanAssign("),
    },
  ]);
});

test("a call's stack: from the user's call, cucumber's frames on top left out", async () => {
  const [call] = await recorded(() => {
    cucumber.Given("a step", () => undefined);
  });
  const frames = call?.stack
    ?.split("\n")
    .filter((line) => /^\s*at /.test(line));
  expect(frames?.[0]).toContain(at('cucumber.Given("a step"'));
  expect(call?.stack).not.toContain("@cucumber/cucumber");
});

test("cucumber's own checks and errors, as the call is made", async () => {
  await expect(
    recorded(() => {
      // @ts-expect-error: an invalid pattern
      cucumber.Given(42, () => undefined);
    }),
  ).rejects.toThrow(
    "Invalid first argument: should be a string or regular expression",
  );
});

test("a parameter type cucumber refuses (a second of one name, caught): no call", async () => {
  const calls = await recorded(() => {
    const color = { name: "color", regexp: /red/ };
    cucumber.defineParameterType(color);
    try {
      cucumber.defineParameterType(color);
    } catch {
      // As a user might.
    }
  });
  expect(calls.map(({ method }) => method)).toEqual(["defineParameterType"]);
});

test("cucumber's builder its own again after (and after an error): outside the load, its own error", async () => {
  const builder = cucumber.supportCodeLibraryBuilder as unknown as Record<
    string,
    unknown
  >;
  // Every field the observer swaps (`reset()`'s, `status`), as it was (cucumber's `methods` a Proxy
  // that throws as it's read: not compared).
  const fields = Object.keys(builder).filter((field) => field !== "methods");
  const before = fields.map((field) => builder[field]);
  await recorded(() => {
    cucumber.Given("a step", () => undefined);
  });
  await expect(
    recorded(() => {
      throw new Error("a support file's");
    }),
  ).rejects.toThrow("a support file's");
  expect(fields.map((field) => builder[field])).toEqual(before);
  for (const field of [
    "World",
    "parameterTypeRegistry",
    "stepDefinitionConfigs",
  ]) {
    expect(Object.getOwnPropertyDescriptor(builder, field)).toHaveProperty(
      "writable",
      true,
    );
  }
  expect(() => cucumber.Given("late", () => undefined)).toThrow(
    "isn't running",
  );
});

test("each step call with cucumber's `DataTable` (its code's `instanceof` holds), no other call", async () => {
  const calls = await recorded(() => {
    cucumber.Given("a step", function given() {});
    cucumber.defineStep("any step", function anything() {});
    cucumber.Before(function before() {});
    cucumber.BeforeAll(function beforeAll() {});
  });
  expect(calls.map(({ method, DataTable }) => [method, DataTable])).toEqual([
    ["Given", cucumber.DataTable],
    ["defineStep", cucumber.DataTable],
    ["Before", undefined],
    ["BeforeAll", undefined],
  ]);
});
