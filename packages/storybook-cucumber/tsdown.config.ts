import { readFileSync } from "node:fs";
import { defineConfig } from "tsdown";

/** The published package's exports (`package.json`'s `publishConfig.exports`): each subpath's conditions. */
const {
  publishConfig,
}: {
  publishConfig: { exports: Record<string, string | Record<string, string>> };
} = JSON.parse(readFileSync("package.json", "utf8"));

/**
 * The source of each export's declarations: the exports with a `types` condition
 * (`./dist/<path>.d.mts`, made from `src/<path>.ts`). An export without one gets none: the preset,
 * which only Storybook loads, as JavaScript (as Storybook's addon template exports its own).
 */
const typedEntries = Object.entries(publishConfig.exports).flatMap(
  ([subpath, conditions]) => {
    const types = typeof conditions === "string" ? undefined : conditions.types;
    if (types === undefined) {
      return [];
    }
    const source = /^\.\/dist\/(.+)\.d\.mts$/.exec(types)?.[1];
    if (source === undefined) {
      throw new Error(
        `package.json: the "${subpath}" export's types (${types}) aren't a ./dist/<path>.d.mts`,
      );
    }
    return [`src/${source}.ts`];
  },
);

export default defineConfig([
  {
    platform: "node",
    // Every module: pages load the addon's own by path, not by its exports.
    entry: ["src/**/*.{ts,tsx}", "!**/__*__/**"],
    format: "esm",
    outDir: "dist",
    // Declarations for what users can import only: the exports `package.json` types.
    dts: { entry: typedEntries, tsc: { eager: true } },
    sourcemap: true,
    unbundle: true,
  },
]);
