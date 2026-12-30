// An e2e worker's Vite with `E2E="--vite 6"` (or 7): that version in place of the repository's
// (`../../vitest.utils.ts`' `e2eViteArgs` loads this file before anything else of the worker), for
// the nested Vitest and Storybook, which import `vite` by its name. The versions are the root's
// `vite-6` and `vite-7` (`package.json`), so here each import of `vite` finds one of those: by its
// name, or by its file (Vite writes it into a config file it loads). What the worker starts, a
// nested Vitest's workers and Storybook's own process, does the same (`NODE_OPTIONS`). An import that
// still found the repository's Vite would mix the two unseen: it's an error. Outside `../features/`:
// not the e2e project's support code.
import { realpathSync } from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runOptions } from "./runOptions.ts";

const repository = path.resolve(import.meta.dirname, "../..");

const { vite: version } = runOptions;
if (version === undefined) {
  throw new Error('viteVersion.ts is loaded without `E2E="--vite <version>"`');
}

/** The folder of the root's package `name`, as the URL of its files begins. */
const folderOf = (name: string) =>
  `${pathToFileURL(realpathSync(path.join(repository, "node_modules", name))).href}/`;

const own = folderOf("vite");
const other = folderOf(`vite-${version}`);

// eslint-disable-next-line n/no-unsupported-features/node-builtins -- experimental on Node 24, no warning printed.
module.registerHooks({
  resolve: (specifier, context, nextResolve) => {
    if (specifier === "vite" || specifier.startsWith("vite/")) {
      return nextResolve(specifier.replace("vite", `vite-${version}`), {
        ...context,
        parentURL: import.meta.url,
      });
    }
    const found = nextResolve(specifier, context);
    return found.url.startsWith(own)
      ? nextResolve(found.url.replace(own, other), context)
      : found;
  },
  load: (url, context, nextLoad) => {
    if (url.startsWith(own)) {
      throw new Error(`E2E="--vite ${version}", but ${url} was imported`);
    }
    return nextLoad(url, context);
  },
});

const option = `--import=${import.meta.url}`;
if (!process.env.NODE_OPTIONS?.includes(option)) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, option]
    .filter(Boolean)
    .join(" ");
}
