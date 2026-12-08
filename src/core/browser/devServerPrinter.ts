// A page's error printed on a Vite dev server Vitest doesn't run (Storybook's preview in `storybook
// dev`), by Vitest's own printer: `vitest/node`'s `Logger`, its `formatError` given the least of a
// Vitest and a project it reads (not documented API: `formatError` reads its Vitest's `logger`'s
// `highlight`, the project's `config.root` for the frames' paths and `config.onStackTrace`, its
// `vite.environments` for the code frame's module, its `browser.parseErrorStacktrace` for a
// page's stack; its Vitest set directly, as `setVitest` would also register process listeners).
// A page's frames mapped as the locator maps them (`./devServerLocate.ts`'s `devServerFrames`: the
// server's module graph and source maps), the stacks of the error and its causes asked first;
// Vitest's own ignored frames left out, then the project's `onStackTrace` asked, as a test's error
// (the caller gives it: no Vitest config here). Plain text: the page's console and Storybook's panel
// print ANSI codes as they are (the page's diff has them too: its colours on in every browser).
// `vitest/node` loaded as the first error is printed (Storybook's process has no Vitest). Main
// only.
import { parseErrorStacktrace } from "@vitest/utils/source-map";
import { Writable } from "node:stream";
import { stripVTControlCharacters } from "node:util";
import type { ChainPrinter } from "../../utils/errorTree.ts";
import type { FrameFilter } from "../plugin/frames.ts";
import { type DevServer, devServerFrames } from "./devServerLocate.ts";

/** The stacks of `error` and its cause chain (the printer's copy: each cause an object, or text). */
const stacksOf = (error: object) => {
  const stacks: string[] = [];
  const seen = new Set<object>();
  let current: unknown = error;
  while (
    typeof current === "object" &&
    current !== null &&
    !seen.has(current)
  ) {
    seen.add(current);
    const stack: unknown = Reflect.get(current, "stack");
    if (typeof stack === "string") {
      stacks.push(stack);
    }
    current = Reflect.get(current, "cause");
  }
  return stacks;
};

/**
 * Vitest's `Logger`, as the printer uses it: its `formatError` (which writes to a stream of its own),
 * a project's Vitest set; its own streams a sink (on a terminal's, it would hide the cursor).
 */
const loggerOf = async () => {
  const { Logger } = await import("vitest/node");
  const sink = new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    },
  });
  const logger = new Logger(sink, sink);
  const vitest = { config: { clearScreen: false }, logger, projects: [] };
  Reflect.set(logger, "ctx", vitest);
  return logger;
};

/**
 * Vitest's printer of a page's error and its cause chain on dev server `vite`, with a project's
 * config: `root` (frames' paths relative to it), `onStackTrace` (which frames it prints, as a
 * project's: e.g. `../plugin/frames.ts`' `frameFilterOf`).
 */
export const devServerPrinter = (
  vite: DevServer,
  { root, onStackTrace }: { root: string; onStackTrace: FrameFilter },
): ChainPrinter => {
  const framesOf = devServerFrames(vite);
  let logger: ReturnType<typeof loggerOf> | undefined;
  return async (error, { codeFrame }) => {
    const mapping = await framesOf(stacksOf(error));
    const project = {
      config: { root, onStackTrace },
      vite: { environments: vite.environments },
      browser: {
        parseErrorStacktrace: (
          each: Parameters<typeof parseErrorStacktrace>[0],
          options: Parameters<typeof parseErrorStacktrace>[1],
        ) => parseErrorStacktrace(each, { ...options, ...mapping }),
      },
    };
    const { output } = (await (logger ??= loggerOf())).formatError(error, {
      project: project as never,
      verbose: false,
      showCodeFrame: codeFrame,
    });
    return stripVTControlCharacters(output);
  };
};
