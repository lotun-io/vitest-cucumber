// Storybook's own process (`storybook build`: `../features/support/storybookPreview.ts`' `build`),
// while this repository's coverage collects its subprocesses' (`coverage.autoAttachSubprocess`):
// the repository's TypeScript (`src/`, `packages/*/src/`) loaded as Node loads it, its types
// stripped and every position kept. Storybook loads each `.ts` module through a hook of its own
// (`storybook/internal/bin/loader`: esbuild's `transformSync`, no source map, short-circuited), so
// the process's coverage counts esbuild's output, which the report maps onto the file as Node
// strips it (`../../vitest.utils.ts`' `nodeSourceCoverage`): shorter, its types and comments gone,
// its counts landed on the file's first lines (most of the addon's preset at 0%, 2026-12-09).
// Ours runs before Storybook's, which it registers as it first loads a config: from Node 26 with
// `module.registerHooks`, the last registered running first (ours registered again right after
// it), before with `module.register`, whose hooks run after the synchronous ones (ours registered
// as this module loads). `amaro`'s stripping, the one Node uses (`module.stripTypeScriptTypes`
// warns as it's first called, into the build's output the checks read). Outside `../features/`:
// not the e2e project's support code.
import { transformSync } from "amaro";
import { readFileSync } from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = path.resolve(import.meta.dirname, "../..");

/** Whether `file` is the repository's own TypeScript: the plugin's sources, a workspace package's. */
const isRepositorySource = (file: string) =>
  file.endsWith(".ts") &&
  /^(?:src|packages\/[^/]+\/src)\//.test(
    path.relative(repository, file).split(path.sep).join("/"),
  );

/** The repository's modules as Node loads them (types stripped, positions kept), the rest as it is. */
const hooks: module.RegisterHooksOptions = {
  load: (url, context, nextLoad) => {
    const file = url.startsWith("file:") ? fileURLToPath(url) : undefined;
    if (file === undefined || !isRepositorySource(file)) {
      return nextLoad(url, context);
    }
    return {
      format: "module",
      shortCircuit: true,
      source: transformSync(readFileSync(file, "utf8"), { mode: "strip-only" })
        .code,
    };
  },
};

// Experimental on Node 24 (no warning printed): Storybook's own hook is registered with it from
// Node 26, and this module runs in this repository's coverage runs alone.
// eslint-disable-next-line n/no-unsupported-features/node-builtins -- as above.
const registerHooks = module.registerHooks.bind(module);
registerHooks(hooks);
// eslint-disable-next-line n/no-unsupported-features/node-builtins -- as above.
module.registerHooks = (options) => {
  const registered = registerHooks(options);
  registerHooks(hooks);
  return registered;
};
