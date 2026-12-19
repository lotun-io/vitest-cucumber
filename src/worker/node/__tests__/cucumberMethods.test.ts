// Node mode's methods for cucumber (`../cucumberMethods.ts`), each call recorded with its arguments as
// given, at its line, and `cucumberCompatibility()`'s setup file (`../compatibilitySetup.ts`), which
// writes them on cucumber's own exports: `require` and cucumber's ES module entry then get them.
// The setup file takes them through main's alias (`vi.importActual`), which this project hasn't:
// here it's given the methods module itself. Both imported as the file runs, in order: Vitest's
// module runner loads a test file's external imports, cucumber's, before its earlier imports have
// run (seen 2026-12-11, Vitest 5.1.2), and the imports' order is Prettier's.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { pluginRuntimeOptions } from "../../platform/conventions.ts";
import { locateCalls } from "../../platform/locate.ts";
import { startRecording, stopRecording } from "../../support/recording.ts";
import { nodeHost } from "../host.ts";

const methods = await import("../cucumberMethods.ts");
vi.spyOn(vi, "importActual").mockResolvedValueOnce(methods);
await import("../compatibilitySetup.ts");
vi.restoreAllMocks();
const cucumber = await import("@cucumber/cucumber");

const cwd = slash(path.resolve(import.meta.dirname, "../../../.."));
const uri = "src/worker/node/__tests__/cucumberMethods.test.ts";
const required = createRequire(import.meta.url)(
  "@cucumber/cucumber",
) as typeof cucumber;

/** `uri:line` of the line of this file holding `text`. */
const at = (text: string) =>
  `${uri}:${String(
    readFileSync(import.meta.filename, "utf8")
      .split("\n")
      .findIndex((line) => line.includes(text)) + 1,
  )}`;

/** The calls `define` makes, recorded, each located as node mode does. */
const recorded = async (define: () => void) => {
  startRecording();
  try {
    define();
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
const color = /red|blue/;

test("every method's call recorded as it's made, in order, at its line, its arguments as given", async () => {
  const calls = await recorded(() => {
    cucumber.Before(function before() {});
    cucumber.Given("an empty cart", function given() {});
    cucumber.defineParameterType({ name: "color", regexp: color });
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
    cucumber.setParallelCanAssign(function canAssign() {
      return true;
    });
  });
  const call = (method: string, args: unknown[], text: string) => ({
    method,
    args,
    convention: "@cucumber/cucumber",
    at: at(text),
  });
  expect(calls.map(shown)).toEqual([
    call("Before", ["fn before"], "cucumber.Before(function before"),
    call(
      "Given",
      ["an empty cart", "fn given"],
      'cucumber.Given("an empty cart"',
    ),
    call(
      "defineParameterType",
      [{ name: "color", regexp: color }],
      "cucumber.defineParameterType({",
    ),
    call(
      "When",
      ["I add {color}", { timeout: 10 }, "fn when"],
      'cucumber.When("I add',
    ),
    call("After", ["@slow", "fn after"], 'cucumber.After("@slow"'),
    call("BeforeStep", ["fn beforeStep"], "cucumber.BeforeStep("),
    call("AfterStep", ["fn afterStep"], "cucumber.AfterStep("),
    call("BeforeAll", [{ timeout: 5 }, "fn beforeAll"], "cucumber.BeforeAll("),
    call("AfterAll", ["fn afterAll"], "cucumber.AfterAll("),
    call("defineStep", ["anything", "fn anything"], "cucumber.defineStep("),
    call("Then", ["done", "fn then"], 'cucumber.Then("done"'),
    call(
      "setWorldConstructor",
      ["fn CartWorld"],
      "cucumber.setWorldConstructor(",
    ),
    call(
      "setDefinitionFunctionWrapper",
      ["fn wrapper"],
      "cucumber.setDefinitionFunctionWrapper(",
    ),
    call("setDefaultTimeout", [1000], "cucumber.setDefaultTimeout("),
    call(
      "setParallelCanAssign",
      ["fn canAssign"],
      "cucumber.setParallelCanAssign(",
    ),
  ]);
});

test("cucumber's steps' data tables: cucumber's own `DataTable`, by node mode's host (its change of cucumber's convention's `stepData`), not on the call", async () => {
  const [step] = await recorded(() => {
    cucumber.Given("a table", () => undefined);
  });
  expect(step).not.toHaveProperty("DataTable");
  const { conventions } = pluginRuntimeOptions(
    () => undefined,
    nodeHost.conventions,
  );
  const { stepData } = conventions["@cucumber/cucumber"];
  const table = { rows: [{ id: "1", cells: [{ value: "a" }] }] };
  const data = stepData([table, { content: "text" }]);
  expect(data[0]).toBeInstanceOf(cucumber.DataTable);
  expect((data[0] as InstanceType<typeof cucumber.DataTable>).raw()).toEqual([
    ["a"],
  ]);
  expect(data[1]).toBe("text");
});

test("a call's stack: from the user's call", async () => {
  const [call] = await recorded(() => {
    cucumber.Given("a step", () => undefined);
  });
  const frames = call?.stack
    ?.split("\n")
    .filter((line) => /^\s*at /.test(line));
  expect(frames?.[0]).toContain(at('cucumber.Given("a step"'));
});

test("cucumber's exports get the plugin's methods, `world` and `context`; the rest cucumber's own", () => {
  expect(cucumber.Given).toBe(methods.Given);
  expect(cucumber.world).toBe(methods.world);
  expect(cucumber.context).toBe(methods.context);
  expect(required.Given).toBe(cucumber.Given);
  expect(required.World).toBe(cucumber.World);
  expect(required.DataTable).toBe(cucumber.DataTable);
  expect(cucumber.World.name).toBe("World");
  expect(cucumber.version).toMatch(/^\d+\.\d+\.\d+/);
});

test("a call outside the support code's load: the plugin's error at the call", () => {
  expect(() => {
    cucumber.Given("too late", () => undefined);
  }).toThrow(
    "[@lotun/vitest-cucumber] Given can only be called while the support code loads (a support file's top level)",
  );
});

test("`world` outside a step or a hook: cucumber's own error", () => {
  expect(() => (cucumber.world as { anything?: unknown }).anything).toThrow(
    "Attempted to access `world` from incorrect scope",
  );
});

test("loaded again once cucumber's exports are the plugin's: `world` falls back to cucumber's own still (through the first copy's)", async () => {
  // @ts-expect-error: the module again, by another id
  const again = (await import("../cucumberMethods.ts?again")) as typeof methods;
  expect(again.Given).not.toBe(methods.Given);
  expect(() => (again.world as { anything?: unknown }).anything).toThrow(
    "Attempted to access `world` from incorrect scope",
  );
});
