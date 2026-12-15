// A preset the e2e harness adds to its kept `storybook dev` server's `.storybook/main.ts` (the
// `storybook-ui-dev` mode, `../features/support/storybookDev.ts`): the case's saves told to the
// server by the harness, not by the file system, so that a switch to the next case reads the
// server's index once the server has handled them. The file system's watchers tell late (macOS:
// seconds) or not at all (chokidar 3, Vite's, has lost a feature written right after a start on a
// loaded CI machine), each part of the server by a watcher of its own. So Vite watches nothing
// (`server.watch: null`: its `server.watcher` a plain emitter, its own handlers and every
// plugin's still on it), and the harness says what it saved:
// - `?saved&files=<json>` (each file written or removed, by path from the project's root, and its
//   event: `add`, `change`, `unlink`): each event emitted on `server.watcher` as chokidar emits it
//   (the event, then `all`): Vite's hot update, the addon's following (`core/preset/devWatch.ts`)
//   and Storybook's builder run as on a save; a `stories` file's also told to Storybook's index
//   (the `storyIndexGenerator` preset's `invalidate`, as Storybook's own watcher does; that watcher
//   still runs, and tells again, the same text: harmless). Answers once Vite's hot update of each
//   file it has modules of has run (its `hotUpdate` hook), no module is reloading, and `quietTime`
//   passed with nothing happening (the addon's own work after an event: reloads, then its own
//   invalidations, then the features map, no signal of its end), with `activity` as it is then.
//   The harness gives up by closing the request (its own deadline); asked `report`, it answers at
//   once what the last saves still wait for.
// - `?activity`: answers the count of what changed what a page shows (`activity`): the harness
//   reads a case's stories again if it moved while they were read.
// Relies on Storybook's internals (no semver; a change fails every switch of the mode): the
// `storyIndexGenerator` preset (the addon's too), its `invalidate` and its `specifierToSlots`'
// `importPathMatcher`s (which saved files are `stories` files); Vite's client environment's
// `reloadModule` and `hot.send` wrapped (what the addon reloads, what Vite sends).
// Repo only: Storybook's own process (its loader loads this file), never the e2e worker's but for
// `seenRoute`.
import type { ServerResponse } from "node:http";
import path from "node:path";
import type { Plugin, UserConfig, ViteDevServer } from "vite";

/** The route the harness tells the server's saves to. */
export const seenRoute = "/__e2e/seen";

/** A saved file's event, as chokidar names it. */
export type SavedKind = "add" | "change" | "unlink";

/** How long nothing happens before the saves are taken as handled (the addon's own work). */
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

/** A file's absolute path as Vite's graph has it (`/`). */
const key = (file: string) => path.resolve(file).replaceAll("\\", "/");

/** Vite's hot updates run (its `hotUpdate` hook), in order: each a mark and a file (`key`). */
let updated: { mark: number; file: string }[] = [];

/** How many hot updates ran: the next one's mark. */
let marks = 0;

/** When anything last happened: a hot update, a module reload begun or ended, an update sent. */
let lastAt = Date.now();

/** The module reloads in flight. */
let reloading = 0;

/**
 * How many things happened that change what a page shows: a hot update of a module, a module
 * reload begun or ended, an update or a reload sent (not a `prune`, nor an index invalidated:
 * Storybook's own watcher tells a saved feature again, late, the same text).
 */
let activity = 0;

/** What each pending answer checks again as anything happens. */
const checks = new Set<() => void>();

const happened = (active: boolean) => {
  lastAt = Date.now();
  if (active) {
    activity += 1;
  }
  for (const check of checks) {
    check();
  }
};

/** The last saves told: their mark and the files whose hot update they wait for. */
let lastSaves: { mark: number; files: { name: string; key: string }[] } = {
  mark: 0,
  files: [],
};

/** What the last saves still wait for. */
const missing = () => [
  ...lastSaves.files
    .filter(
      (file) =>
        !updated.some(
          (update) => update.mark > lastSaves.mark && update.file === file.key,
        ),
    )
    .map(({ name }) => `Vite's hot update: ${name}`),
  ...(reloading > 0 ? [`${String(reloading)} module reload(s)`] : []),
];

/** Resolves once nothing is missing and `quietTime` passed; `false` if `response` closes first. */
const settled = (response: ServerResponse) =>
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
      if (missing().length === 0) {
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

const json = (response: ServerResponse, value: unknown) => {
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(value));
};

/** Tells the server the saves `files`, then answers once it handled them. */
const tellSaves = async (
  root: string,
  server: ViteDevServer,
  generator: IndexGenerator,
  files: [name: string, kind: SavedKind][],
  response: ServerResponse,
) => {
  const stories = [...generator.specifierToSlots.keys()];
  const graph = server.environments.client.moduleGraph;
  lastSaves = { mark: marks, files: [] };
  for (const [name, kind] of files) {
    const file = path.join(root, name);
    // Vite's modules of it, if it's there (a removed file's update is the addon's reload of what
    // imported it: `reloading`).
    if (
      kind !== "unlink" &&
      (graph.getModulesByFile(key(file))?.size ?? 0) > 0
    ) {
      lastSaves.files.push({ name, key: key(file) });
    }
    server.watcher.emit(kind, file);
    server.watcher.emit("all", kind, file);
    const importPath = `./${name}`;
    if (
      stories.some(({ importPathMatcher }) =>
        importPathMatcher.test(importPath),
      )
    ) {
      generator.invalidate(importPath, kind === "unlink");
    }
  }
  if (await settled(response)) {
    json(response, { activity });
  }
};

/** Answers `seenRoute`: the saves told, `report`, or `activity`. */
const answer = async (
  root: string,
  server: ViteDevServer,
  generator: IndexGenerator,
  url: string,
  response: ServerResponse,
) => {
  const query = new URL(url, "http://localhost").searchParams;
  if (query.has("activity")) {
    json(response, { activity });
  } else if (query.has("report")) {
    json(response, { activity, missing: missing() });
  } else {
    await tellSaves(
      root,
      server,
      generator,
      JSON.parse(query.get("files") ?? "[]") as [string, SavedKind][],
      response,
    );
  }
};

/** The plugin recording Vite's hot updates and the module reloads; `seenRoute`. */
const seenPlugin = (
  root: string,
  generator: Promise<IndexGenerator>,
): Plugin => ({
  name: "e2e-storybook-dev-seen",
  configureServer(server) {
    const environment = server.environments.client;
    const reloadModule = environment.reloadModule.bind(environment);
    environment.reloadModule = async (module) => {
      reloading += 1;
      happened(true);
      try {
        await reloadModule(module);
      } finally {
        reloading -= 1;
        happened(true);
      }
    };
    const send = environment.hot.send.bind(environment.hot);
    environment.hot.send = ((...args: Parameters<typeof send>) => {
      send(...args);
      // An update or a reload changes what a page shows; not a `prune` (modules a page dropped, as
      // a read loads it) or a custom event.
      const [payload]: unknown[] = args;
      if (
        typeof payload === "object" &&
        payload !== null &&
        "type" in payload &&
        (payload.type === "update" || payload.type === "full-reload")
      ) {
        happened(true);
      }
    }) as typeof send;
    server.middlewares.use(seenRoute, (request, response, next) => {
      generator
        .then((indexGenerator) =>
          answer(root, server, indexGenerator, request.url ?? "", response),
        )
        .catch(next);
    });
  },
  hotUpdate({ file, modules }) {
    if (this.environment.name === "client") {
      marks += 1;
      updated = [...updated.slice(-1999), { mark: marks, file: key(file) }];
      happened(modules.length > 0);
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
      return ready;
    });
  return {
    ...config,
    // No file system watching: the harness tells the saves (`tellSaves`).
    server: { ...config.server, watch: null },
    plugins: [...(config.plugins ?? []), seenPlugin(root, generator)],
  };
};
