// A preset the e2e harness adds to its kept `storybook dev` server's `.storybook/main.ts` (the
// `storybook-ui-dev` mode, `../features/support/storybookDev.ts`), so that a switch to the next
// case reads the server's index once the server has handled the case's saves. Three parts of the
// server follow a saved file, each by a watcher of its own, either first, each as late as its
// platform makes it (macOS: seconds): Storybook a `stories` file (its watcher invalidates the index:
// the `storyIndexGenerator` preset's `invalidate`, wrapped here), Vite every file it has modules
// of (its hot update: a `hotUpdate` hook, the client environment's), the addon what its plans
// read (`core/preset/devWatch.ts`, on Vite's watcher).
// - `?ready`: answers once Vite's watcher has scanned the project (`ready`): a file written before
//   then may be taken as one it found (`ignoreInitial`), never told of. A started server is asked
//   before the case's files are written.
// - `?begin`: answers a mark (the count of what was seen so far).
// - `?after=<mark>&files=<json>` (each file written or removed since the mark, by path from the
//   project's root): answers once each file was seen after the mark as it is now (its text read
//   as it was seen; a removed file's, gone): by Vite's watcher; a `stories` file by an
//   invalidation; a file Vite has modules of by its hot update; then `quietTime` passed with
//   nothing seen and no module reloading or update sent (the addon's own work after a watcher's
//   event: reloads, then its own invalidations, then the features map, no signal of its end). No
//   clock is compared: Windows' file times and `Date.now()` differ by milliseconds. The harness
//   gives up by closing the request (its own deadline); asked again with `report`, it answers at
//   once what it still waits for.
// Relies on Storybook's internals (no semver; a change fails every switch of the mode, naming what
// it missed): the `storyIndexGenerator` preset (the addon's too), its `invalidate` wrapped and its
// `specifierToSlots`' `importPathMatcher`s read (which saved files are `stories` files); Vite's
// client environment's `reloadModule` and `hot.send` wrapped (what the addon reloads, what Vite
// sends).
// Repo only: Storybook's own process (its loader loads this file), never the e2e worker's but for
// `seenRoute`.
import { readFileSync } from "node:fs";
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

/** What a part of the server saw of a file (`key`): its text then (`null`: gone), in order. */
interface Seen {
  mark: number;
  kind: "watched" | "invalidated" | "updated";
  file: string;
  text: string | null;
}

/** A file's absolute path as every part's events are compared (Windows: any case). */
const key = (file: string) => {
  const resolved = path.resolve(file).replaceAll("\\", "/");
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
};

/** A file's text now (`null`: gone). */
const textOf = (file: string) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

/** The last events seen (a switch's are a few). */
let seen: Seen[] = [];

/** How many events were seen: the next one's mark. */
let marks = 0;

/** When anything last happened: an event, a module reload begun or ended, an update sent. */
let lastAt = Date.now();

/** The module reloads in flight. */
let reloading = 0;

/** What each pending answer checks again as anything happens. */
const checks = new Set<() => void>();

const happened = (kind?: Seen["kind"], file?: string) => {
  lastAt = Date.now();
  if (kind && file) {
    marks += 1;
    seen = [
      ...seen.slice(-1999),
      { mark: marks, kind, file: key(file), text: textOf(file) },
    ];
  }
  for (const check of checks) {
    check();
  }
};

/** Resolves once `check` holds, checked as anything happens; `false` if `response` closes first. */
const once = (response: ServerResponse, holds: () => boolean) =>
  new Promise<boolean>((resolve) => {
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
      if (holds()) {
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
  });

/** The answer to a switch's saves (`{ missing, seen }`). */
const answerSaves = async (
  root: string,
  server: ViteDevServer,
  generator: IndexGenerator,
  query: URLSearchParams,
  response: ServerResponse,
) => {
  const after = Number(query.get("after"));
  const files = (JSON.parse(query.get("files") ?? "[]") as string[]).map(
    (name) => {
      const file = path.join(root, name);
      const text = textOf(file);
      return {
        name,
        key: key(file),
        text,
        story: [...generator.specifierToSlots.keys()].some(
          ({ importPathMatcher }) => importPathMatcher.test(`./${name}`),
        ),
        // Vite's modules of it now (its graph's paths have `/`), if it's there: a removed file's
        // update is the addon's reload of what imported it (`reloading`).
        modules:
          text !== null &&
          (server.environments.client.moduleGraph.getModulesByFile(
            file.replaceAll("\\", "/"),
          )?.size ?? 0) > 0,
      };
    },
  );
  const has = (kind: Seen["kind"], file: string, text: string | null) =>
    seen.some(
      (event) =>
        event.mark > after &&
        event.kind === kind &&
        event.file === file &&
        event.text === text,
    );
  const missing = () =>
    files.flatMap(({ name, key: file, text, story, modules }) => [
      ...(has("watched", file, text) ? [] : [`Vite's watcher: ${name}`]),
      ...(!story || has("invalidated", file, text)
        ? []
        : [`Storybook's index: ${name}`]),
      ...(!modules || has("updated", file, text)
        ? []
        : [`Vite's hot update: ${name}`]),
    ]);
  if (
    !query.has("report") &&
    !(await once(response, () => reloading === 0 && missing().length === 0))
  ) {
    return;
  }
  response.setHeader("Content-Type", "application/json");
  response.end(
    JSON.stringify({
      missing: missing(),
      seen: seen
        .filter(({ mark }) => mark > after)
        .map(
          ({ kind, file, text }) =>
            `${kind} ${path.relative(root, file)}${text === null ? " (gone)" : ""}`,
        ),
    }),
  );
};

/** Answers `seenRoute`: `ready`, `begin`, or a switch's saves. */
const answer = async (
  root: string,
  server: ViteDevServer,
  ready: Promise<void>,
  generator: IndexGenerator,
  request: IncomingMessage,
  response: ServerResponse,
) => {
  const query = new URL(request.url ?? "", "http://localhost").searchParams;
  if (query.has("ready")) {
    await ready;
    response.end("{}");
  } else if (query.has("begin")) {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ mark: marks }));
  } else {
    await answerSaves(root, server, generator, query, response);
  }
};

/** The plugin recording Vite's watcher, its hot updates and the module reloads; `seenRoute`. */
const seenPlugin = (
  root: string,
  generator: Promise<IndexGenerator>,
): Plugin => ({
  name: "e2e-storybook-dev-seen",
  configureServer(server) {
    const ready = new Promise<void>((resolve) => {
      server.watcher.once("ready", () => resolve());
    });
    server.watcher.on("all", (type, file) => {
      if (type !== "addDir" && type !== "unlinkDir") {
        happened("watched", file);
      }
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
    const send = environment.hot.send.bind(environment.hot);
    environment.hot.send = ((...args: Parameters<typeof send>) => {
      send(...args);
      happened();
    }) as typeof send;
    server.middlewares.use(seenRoute, (request, response, next) => {
      generator
        .then((indexGenerator) =>
          answer(root, server, ready, indexGenerator, request, response),
        )
        .catch(next);
    });
  },
  hotUpdate({ file }) {
    if (this.environment.name === "client") {
      happened("updated", file);
    }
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
        happened("invalidated", path.join(root, importPath));
        invalidate(importPath, removed);
      };
      return ready;
    });
  return {
    ...config,
    plugins: [...(config.plugins ?? []), seenPlugin(root, generator)],
  };
};
