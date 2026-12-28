import { createRequire } from "node:module";
import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import {
  type CompatibleLibrary,
  cucumberCompatibility,
} from "../compatibility.ts";
import { markedApi } from "../instances.ts";

/** `cucumber()`'s plugin as a project's resolved plugins hold it. */
const cucumberInstance = {
  name: "@lotun/vitest-cucumber",
  api: markedApi({ owner: "cucumber()", extended: false }),
};

/** Another plugin of the project's. */
const other = { name: "vite:other" };

/**
 * The plugin's `configureVitest`, for a project of `plugins`, browser mode or not: its setup files
 * then.
 */
const setUp = (
  plugin: ReturnType<typeof cucumberCompatibility>,
  { browser = false, plugins = [cucumberInstance, plugin] as object[] } = {},
) => {
  const hook = plugin.configureVitest as (context: unknown) => void;
  const setupFiles = ["/project/setup.ts"];
  hook({
    project: {
      config: { browser: { enabled: browser }, setupFiles },
      vite: { config: { plugins } },
    },
  });
  return setupFiles;
};

/** The plugin's hook `name`, called with `args`. */
const call = (
  plugin: ReturnType<typeof cucumberCompatibility>,
  name: "config" | "resolveId" | "load",
  ...args: unknown[]
) => (plugin[name] as (...args: unknown[]) => unknown)(...args);

test("@cucumber/cucumber resolves to the plugin's module, its subpaths cucumber's own", () => {
  const plugin = cucumberCompatibility("@cucumber/cucumber");
  expect(plugin.name).toBe("@lotun/vitest-cucumber:compatibility");
  const { resolve } = call(plugin, "config") as {
    resolve: { alias: { find: RegExp; replacement: string }[] };
  };
  const [alias] = resolve.alias;
  expect(alias?.find.test("@cucumber/cucumber")).toBe(true);
  expect(alias?.find.test("@cucumber/cucumber/api")).toBe(false);
  expect(alias?.find.test("@cucumber/cucumber-expressions")).toBe(false);
  expect(call(plugin, "resolveId", alias?.replacement)).toBe(
    alias?.replacement,
  );
  expect(call(plugin, "resolveId", "@cucumber/cucumber/api")).toBeUndefined();
});

test("the plugin's module: cucumber's CommonJS exports, but its methods, `world` and `context`", () => {
  const plugin = cucumberCompatibility("@cucumber/cucumber");
  const [alias] = (
    call(plugin, "config") as { resolve: { alias: { replacement: string }[] } }
  ).resolve.alias;
  const code = call(plugin, "load", alias?.replacement) as string;
  const entry = createRequire(import.meta.url).resolve("@cucumber/cucumber");
  expect(entry).toMatch(/index\.js$/);
  expect(code).toBe(
    `export * from ${JSON.stringify(entry)};\n` +
      `export { Given, When, Then, defineStep, Before, After, BeforeStep, AfterStep, BeforeAll, AfterAll, defineParameterType, setDefaultTimeout, setDefinitionFunctionWrapper, setParallelCanAssign, setWorldConstructor, world, context } from ${JSON.stringify(ownModule("worker/node/cucumberMethods"))};\n`,
  );
  expect(call(plugin, "load", "/project/other.ts")).toBeUndefined();
});

test("a library it doesn't run: the plugin's error as it's made", () => {
  for (const library of [
    "@cucumber/cucumber-node",
    "cucumber",
    undefined,
    ["@cucumber/cucumber"],
  ]) {
    expect(() => cucumberCompatibility(library as CompatibleLibrary)).toThrow(
      `[@lotun/vitest-cucumber] cucumberCompatibility() can't run ${JSON.stringify(library)}, only "@cucumber/cucumber"`,
    );
  }
});

test("node mode with cucumber(): its setup file first", () => {
  const plugin = cucumberCompatibility("@cucumber/cucumber");
  expect(setUp(plugin)).toEqual([
    ownModule("worker/node/compatibilitySetup"),
    "/project/setup.ts",
  ]);
});

test("a browser project: the plugin's error as Vitest sets it up", () => {
  const plugin = cucumberCompatibility("@cucumber/cucumber");
  expect(() => {
    setUp(plugin, { browser: true });
  }).toThrow(
    "[@lotun/vitest-cucumber] cucumberCompatibility() runs in node mode only: @cucumber/cucumber's own code needs Node.js, and this project runs its tests in a browser",
  );
});

test("a project without cucumber(): the plugin's error as Vitest sets it up", () => {
  const plugin = cucumberCompatibility("@cucumber/cucumber");
  expect(() => {
    setUp(plugin, { plugins: [other, plugin] });
  }).toThrow(
    "[@lotun/vitest-cucumber] cucumberCompatibility() needs cucumber() in the same project's plugins",
  );
});
