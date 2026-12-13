// A preset the e2e harness adds to its kept `storybook dev` server's `.storybook/main.ts` (the
// `storybook-ui-dev` mode, `../features/support/storybookDev.ts`), so that a switch to the next
// case reads the server's index once the server has seen the case's saves: Storybook follows a
// `stories` file by its own watcher (it invalidates the index: the `storyIndexGenerator` preset's
// `invalidate`, wrapped here), Vite and the addon every other file by Vite's (`server.watcher`),
// two watchers, either first, each as late as its platform makes it (macOS' FSEvents: seconds).
// Asked `seenRoute` with the saves (`since`: when they began, `Date.now()`; `files`: each file
// written or removed, by path from the project's root), it answers once each file had an event of
// Vite's watcher at or after its save (its modification time; a removed file's, `since`), each
// `stories` file an invalidation at or after it, and then `quietTime` passed with none of those
// and no module reloading (the addon's own work after a watcher's event, its
// `core/preset/devWatch.ts`: reloads, then its own invalidations, then the features map, no
// signal of its end). The harness gives up as it closes the request (its own deadline, an
// `AbortSignal`); asked again with `report`, it answers at once what it still waits for.
// Relies on Storybook's internals (no semver; a change fails every switch of the mode, naming what
// it missed): the `storyIndexGenerator` preset (the addon's too), its `invalidate` wrapped and its
// `specifierToSlots`' `importPathMatcher`s read (which saved files are `stories` files); Vite's
// `reloadModule` of the client environment wrapped (what the addon reloads).
// Repo only: Storybook's own process (its loader loads this file), never the e2e worker's but for
// `seenRoute`.
import { stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin, UserConfig, ViteDevServer } from "vite";

/** The route the harness asks of a switch's saves. */
export const seenRoute = "/__e2e/seen";

/** How long nothing is seen before the saves are taken as handled (the addon's own work). */
const quietTime = 100;

/** What the preset needs of Storybook's index generator (internal). */
interface IndexGenerator {
  invalidate: (importPath: string, removed: boolean) => void;
  /** Each `stories` entry's matcher of import paths (`./features/a.feature`). */
  specifierToSlots: Map<{ importPathMatcher: RegExp }, unknown>;
}

/** What Storybook gives a preset's `viteFinal`. */
interface PresetOptions {
  configDir: string;
  presets: {
    apply: (name: "storyIndexGenerator") => Promise<IndexGenerator | undefined>;
  };
}

/** What the server saw: a watcher's event or an invalidation, of a file (`key`), at `Date.now()`. */
interface Seen {
  at: number;
  kind: "watched" | "invalidated";
  file: string;
}

/** A file's absolute path as both watchers' events are compared (Windows: any case). */
const key = (file: string) => {
  const resolved = path.resolve(file).replaceAll("\\", "/");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
};

/** The last events seen (a switch's are a few). */
let seen: Seen[] = [];

/** When anything last happened: an event, a module reload begun or ended. */
let lastAt = Date.now();

/** The module reloads in flight. */
let reloading = 0;

/** What each pending answer checks again as anything happens. */
const checks = new Set<() => void>();

const happened = (event?: Omit<Seen, "at">) => {
  lastAt = Date.now();
  if (event) {
    seen = [...seen.slice(-1999), { ...event, at: lastAt }];
  }
  for (const check of checks) {
    check();
  }
};

/**
 * The answer to a switch's saves (`{ missing, seen }`): once seen, or at once with `report`; none if
 * the harness closed the request first.
 */
const answer = async (
  root: string,
  generator: IndexGenerator,
  request: IncomingMessage,
  response: ServerResponse,
) => {
  const query = new URL(request.url ?? "", "http://localhost").searchParams;
  const since = Number(query.get("since"));
  const files = (JSON.parse(query.get("files") ?? "[]") as string[]).map(
    (file) => ({
      name: file,
      key: key(path.join(root, file)),
      story: [...generator.specifierToSlots.keys()].some(
        ({ importPathMatcher }) => importPathMatcher.test(`./${file}`),
      ),
    }),
  );
  const savedAt = new Map<string, number>();
  for (const file of files) {
    // A file's modification time is never after its watchers' events of it: an event of an
    // earlier save (a late one, the previous case's) is not this one's.
    const modified = await stat(path.join(root, file.name)).then(
      ({ mtimeMs }) => Math.floor(mtimeMs),
      () => since,
    );
    savedAt.set(file.key, Math.max(since, modified));
  }
  const has = (kind: Seen["kind"], file: string) =>
    seen.some(
      (event) =>
        event.kind === kind &&
        event.file === file &&
        event.at >= (savedAt.get(file) ?? since),
    );
  const missing = () =>
    files.flatMap(({ name, key: file, story }) => [
      ...(has("watched", file) ? [] : [`Vite's watcher: ${name}`]),
      ...(!story || has("invalidated", file)
        ? []
        : [`Storybook's index: ${name}`]),
    ]);
  const waited =
    query.has("report") ||
    (await new Promise<boolean>((resolve) => {
      let quiet: NodeJS.Timeout | undefined;
      const done = (answered: boolean) => {
        clearTimeout(quiet);
        checks.delete(check);
        response.off("close", closed);
        resolve(answered);
      };
      const closed = () => done(false);
      const check = () => {
        clearTimeout(quiet);
        if (reloading === 0 && missing().length === 0) {
          quiet = setTimeout(
            () => done(true),
            Math.max(0, lastAt + quietTime - Date.now()),
          );
        }
      };
      // The harness gave up (its deadline): nothing to answer.
      response.once("close", closed);
      checks.add(check);
      check();
    }));
  if (!waited) {
    return;
  }
  response.setHeader("Content-Type", "application/json");
  response.end(
    JSON.stringify({
      missing: missing(),
      seen: seen
        .filter(({ at }) => at >= since)
        .map(
          ({ at, kind, file }) =>
            `${String(at - since)} ms ${kind} ${path.relative(root, file)}`,
        ),
    }),
  );
};

/** The plugin recording Vite's watcher and the module reloads, answering `seenRoute`. */
const seenPlugin = (
  root: string,
  generator: Promise<IndexGenerator>,
): Plugin => ({
  name: "e2e-storybook-dev-seen",
  configureServer(server: ViteDevServer) {
    server.watcher.on("all", (_type, file) => {
      happened({ kind: "watched", file: key(file) });
    });
    const environment = server.environments.client;
    const reloadModule = environment.reloadModule.bind(environment);
    environment.reloadModule = async (module) => {
      reloading += 1;
      happened();
      try {
        await reloadModule(module);
      } finally {
        reloading -= 1;
        happened();
      }
    };
    server.middlewares.use(seenRoute, (request, response, next) => {
      generator
        .then((ready) => answer(root, ready, request, response))
        .catch(next);
    });
  },
});

export const viteFinal = (config: UserConfig, options: PresetOptions) => {
  const root = path.resolve(options.configDir, "..");
  const generator = options.presets
    .apply("storyIndexGenerator")
    .then((ready) => {
      if (!ready) {
        throw new Error("storybook dev has no index generator");
      }
      const invalidate = ready.invalidate.bind(ready);
      ready.invalidate = (importPath, removed) => {
        happened({
          kind: "invalidated",
          file: key(path.join(root, importPath)),
        });
        invalidate(importPath, removed);
      };
      return ready;
    });
  return {
    ...config,
    plugins: [...(config.plugins ?? []), seenPlugin(root, generator)],
  };
};
