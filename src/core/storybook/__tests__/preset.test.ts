import { EventEmitter } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { convertPathToPattern, glob } from "tinyglobby";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import type { Plugin } from "vitest/config";
import { ownModule } from "../../utils/ownModule.ts";
import {
  experimental_indexers,
  experimental_serverChannel,
  previewAnnotations,
  viteFinal,
} from "../preset.ts";
import { featuresMapId } from "../preset/featuresModule.ts";
import { type PresetOptions, projectOf } from "../preset/project.ts";
import {
  isPreviewSupport,
  mayBePreviewSupport,
  previewSupportId,
} from "../preset/supportModule.ts";

/**
 * A Storybook project of the test's own: its support code (a Storybook step), a stories file and its
 * feature file.
 */
const project = mkdtempSync(path.join(tmpdir(), "preset-"));
const configDir = path.join(project, ".storybook");
for (const [name, content] of Object.entries({
  "steps/stories.ts": `Given("the {storybook:story} story", (story) => {});
Given("the stories of {storybook:storiesFile}", (file) => {});`,
  "src/Login.stories.ts": `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Page } from "./Page";

const meta = { title: "Cucumber/Login", component: Page } satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LogIn: Story = { tags: ["smoke"] };
export const JustThePage: Story = {};
`,
  "src/Page.stories.ts": 'export default { title: "Page" };\n',
  // No title written: Storybook's automatic one, by its `stories`.
  "src/parts/Card.stories.ts": "export default {};\nexport const Plain = {};\n",
  "src/parts/Card.feature": `Feature: Card
  Background:
    Given the stories of "./Card.stories.ts"
  Scenario: Plain
    Given the "Plain" story
`,
  // No title written, and no `stories` pattern matches it.
  "elsewhere/Unlisted.stories.ts": "export default {};\n",
  "src/Unlisted.feature": `Feature: Unlisted
  Background:
    Given the stories of "elsewhere/Unlisted.stories.ts"
  Scenario: A
    Given the "default" story
`,
  "src/Typo.stories.ts":
    'export default { title: "Typo" };\nexport const Primary = {};\n',
  "src/Typo.feature": `Feature: Typo
  Background:
    Given the stories of "./Typo.stories.ts"
  Scenario: A typo
    Given the "Primry" story
`,
  "src/Login.feature": `Feature: Login
  Background:
    Given the stories of "./Login.stories.ts"
    And I see the "Log in" button

  @smoke
  Scenario: Log in
    Given the "LogIn" story
    When I click the "Log in" button

  Scenario Outline: Sign up then log out with <first>
    Given the "JustThePage" story
    When I click the "<first>" button

    Examples:
      | first   |
      | Log in  |
      | Sign up |
`,
})) {
  mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
  writeFileSync(path.join(project, name), content);
}
afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

const makeTitle = (title?: string) => title ?? "Auto";

/**
 * Storybook's options to the preset's functions: its config folder, its presets (their `stories`),
 * the addon entry's options (the plugin's: its support files, from the project's folder; an
 * absolute path from `path.join` isn't a glob on Windows).
 */
const options = {
  configDir,
  vitestCucumber: { import: ["steps/*.ts"] },
  presets: {
    apply: (name: string) =>
      Promise.resolve(
        name === "stories"
          ? ["../src/**/*.stories.ts", "../src/**/*.feature"]
          : undefined,
      ),
  },
} as unknown as PresetOptions;

/** Runs `run` as Storybook's own process does (no `VITEST`, which this test run sets). */
const inStorybook = async <T>(run: () => Promise<T>) => {
  vi.stubEnv("VITEST", "");
  try {
    return await run();
  } finally {
    vi.unstubAllEnvs();
  }
};

/** Storybook's indexer (stubbed: Storybook's own isn't loaded here). */
const storybookIndexer = {
  test: /\.stories\.ts$/,
  createIndex: async () => [],
};

describe("Storybook's indexers, and ours for a feature file", () => {
  test("a feature file: its stories module indexed as Storybook's CSF indexer does, under its stories file's title", async () => {
    const indexers = await experimental_indexers([storybookIndexer], options);
    expect(indexers[1]).toBe(storybookIndexer);
    const feature = path.join(project, "src/Login.feature");
    const [indexer] = indexers;
    expect(indexer?.test.test(feature)).toBe(true);
    const entries = await inStorybook(async () =>
      indexer?.createIndex(feature, { makeTitle }),
    );
    expect(
      entries?.map(({ exportName, name, title, tags }) => ({
        exportName,
        name,
        title,
        tags,
      })),
    ).toEqual([
      // Its scenarios' stories alone: no story of the feature's own.
      {
        exportName: "LogIn",
        name: "Log in",
        title: "Cucumber/Login/Feature: Login/Log in",
        tags: ["smoke", "@smoke", "!autodocs", "!manifest", "play-fn"],
      },
      {
        exportName: "SignUpThenLogOutWithLogIn",
        name: "Sign up then log out with Log in",
        title:
          "Cucumber/Login/Feature: Login/Sign up then log out with <first>",
        tags: ["!autodocs", "!manifest", "play-fn"],
      },
      {
        exportName: "SignUpThenLogOutWithSignUp",
        name: "Sign up then log out with Sign up",
        title:
          "Cucumber/Login/Feature: Login/Sign up then log out with <first>",
        tags: ["!autodocs", "!manifest", "play-fn"],
      },
    ]);
  });

  test("a stories file that writes no title: Storybook's automatic one (by its `stories`), then the feature's label; the ids made from it", async () => {
    const [indexer] = await experimental_indexers([], options);
    const entries = await inStorybook(async () =>
      indexer?.createIndex(path.join(project, "src/parts/Card.feature"), {
        makeTitle,
      }),
    );
    expect(entries?.map(({ title, __id }) => ({ title, __id }))).toEqual([
      {
        title: "parts/Card/Feature: Card/Plain",
        __id: "parts-card-feature-card--plain",
      },
    ]);
  });

  test("a stories file with no title to take (none written, no `stories` pattern matches it): the feature's error, at its stories file step", async () => {
    const [indexer] = await experimental_indexers([], options);
    await expect(
      inStorybook(async () =>
        indexer?.createIndex(path.join(project, "src/Unlisted.feature"), {
          makeTitle,
        }),
      ),
    ).rejects.toThrow(
      /- elsewhere\/Unlisted\.stories\.ts has no title, give its meta a "title" or match the file with a pattern in Storybook's "stories"\n {4}src\/Unlisted\.feature:3$/,
    );
  });
});

describe("a broken feature file (here a story its stories file doesn't have)", () => {
  const typo = path.join(project, "src/Typo.feature");
  const indexerOf = async () =>
    (await experimental_indexers([storybookIndexer], options))[0];

  test("stops Storybook's index: the indexer throws, its errors listed", async () => {
    await expect(
      inStorybook(async () =>
        (await indexerOf())?.createIndex(typo, { makeTitle }),
      ),
    ).rejects.toThrow('src/Typo.stories.ts has no story "Primry"');
  });

  test("in the addon's Vitest runs (`VITEST` set): its own story alone, hidden, under Storybook's automatic title (its module throws the error, its story tests failing with it; a docs page of it finds it); a feature that can be used: its entries there too", async () => {
    vi.stubEnv("VITEST", "true");
    try {
      const indexer = await indexerOf();
      const broken = await indexer?.createIndex(typo, { makeTitle });
      expect(
        broken?.map(({ type, exportName, name, title, tags }) => ({
          type,
          exportName,
          name,
          title,
          tags,
        })),
      ).toEqual([
        {
          type: "story",
          exportName: "__vitestCucumberFeature",
          name: "Vitest Cucumber Feature",
          title: "Auto",
          tags: ["!dev", "!test", "!autodocs", "!manifest"],
        },
      ]);
      expect(
        await indexer?.createIndex(path.join(project, "src/Login.feature"), {
          makeTitle,
        }),
        // Its scenarios' stories alone (three), no story of the feature's own.
      ).toHaveLength(3);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

test("`viteFinal` adds the project's plugins to the config's: in the addon's Vitest runs (`VITEST` set) story tests' (`../../storybookPlugin.ts`), in Storybook's own process the preview's, and a build's marks", async () => {
  const existing = { name: "existing" };
  vi.stubEnv("VITEST", "true");
  const tests = await viteFinal({ plugins: [existing] }, options);
  vi.stubEnv("VITEST", "");
  const preview = await viteFinal({ plugins: [existing] }, options);
  vi.unstubAllEnvs();
  const names = (plugins: unknown[] | undefined) =>
    (plugins as { name: string }[] | undefined)?.map(({ name }) => name);
  expect(names(tests.plugins)).toEqual([
    "existing",
    "vitest-cucumber:browser",
    "vitest-cucumber:storybook",
    "vitest-cucumber:storybook-tests",
  ]);
  expect(names(preview.plugins)).toEqual([
    "existing",
    "vitest-cucumber:storybook-first-parameter-marks",
    "vitest-cucumber:storybook-preview",
  ]);
});

describe("each Storybook page's own modules", () => {
  test("story tests (`VITEST` set) get their annotation, Storybook's preview its own", () => {
    vi.stubEnv("VITEST", "true");
    expect(previewAnnotations(["a.ts"])).toEqual([
      "a.ts",
      ownModule("worker/storybook/vitest/annotation"),
    ]);
    vi.stubEnv("VITEST", "");
    expect(previewAnnotations()).toEqual([
      ownModule("worker/storybook/preview/annotation"),
    ]);
    vi.unstubAllEnvs();
  });

  test("the placeholder's path, as Vite writes it (any query)", () => {
    const placeholder = ownModule("worker/storybook/preview/support");
    expect(isPreviewSupport(placeholder.replaceAll("\\", "/"))).toBe(true);
    expect(isPreviewSupport(`${placeholder}?v=1`)).toBe(true);
    expect(isPreviewSupport(ownModule("worker/storybook/preview/runner"))).toBe(
      false,
    );
    expect(mayBePreviewSupport("./support.mjs")).toBe(true);
    expect(mayBePreviewSupport("./support.ts")).toBe(true);
    expect(mayBePreviewSupport("./supportCode.ts")).toBe(false);
  });

  test("the placeholder's import is the support module's own id, served its code (not the placeholder's path: Vite would cache it as a dependency)", async () => {
    vi.stubEnv("VITEST", "");
    const config = await viteFinal({}, options);
    vi.unstubAllEnvs();
    const plugin = config.plugins?.at(-1) as Plugin;
    const resolveId = plugin.resolveId as (
      this: unknown,
      source: string,
      importer?: string,
    ) => Promise<string | undefined>;
    const load = plugin.load as (
      this: unknown,
      id: string,
    ) => Promise<string | undefined>;
    const runner = ownModule("worker/storybook/preview/runner");
    const placeholder = ownModule("worker/storybook/preview/support");
    const context = {
      resolve: (source: string) =>
        Promise.resolve({
          id: source === "./support" ? placeholder : `/elsewhere/${source}`,
        }),
    };
    expect(await resolveId.call(context, "./support", runner)).toBe(
      previewSupportId,
    );
    expect(
      await resolveId.call(context, "./support.ts", "/src/steps.ts"),
    ).toBeUndefined();
    const code = await load.call({}, previewSupportId);
    expect(code).toContain(
      `await import(${JSON.stringify(path.join(project, "steps/stories.ts").replaceAll("\\", "/"))});`,
    );
    // Its own hot update (a support file changed, or a module one imports) reloads the page.
    expect(code).toContain(
      "if (import.meta.hot) import.meta.hot.accept(() => location.reload());",
    );
    expect(await load.call({}, placeholder)).toBeUndefined();
  });
});

test("the preview's packages are pre-bundled at startup: the runtime's, cucumber never, the support files' globs for Vite's scanner from the project's root", async () => {
  vi.stubEnv("VITEST", "");
  const { plugins } = await viteFinal({}, options);
  vi.unstubAllEnvs();
  const config = (plugins?.at(-1) as Plugin).config as () => {
    optimizeDeps: { include: string[]; exclude: string[]; entries: string[] };
  };
  const { optimizeDeps } = config();
  // Storybook's Vite root is its own: the globs from the project's root (the config folder's
  // parent), found as Vite globs them.
  expect(optimizeDeps.entries).toEqual([
    `${convertPathToPattern(project)}/steps/*.ts`,
  ]);
  expect(await glob(optimizeDeps.entries, { absolute: true })).toEqual([
    path.join(project, "steps/stories.ts").replaceAll("\\", "/"),
  ]);
  expect(optimizeDeps.exclude).toEqual([
    "@lotun/vitest-cucumber",
    "@cucumber/cucumber",
  ]);
  expect(optimizeDeps.include).toContain(
    "@lotun/vitest-cucumber > @cucumber/core",
  );
});

test("the preview's modules have cucumber's worker variables: one page, one worker", async () => {
  vi.stubEnv("VITEST", "");
  const { plugins } = await viteFinal({}, options);
  vi.unstubAllEnvs();
  const config = (plugins?.at(-1) as Plugin).config as () => {
    define: Record<string, string>;
  };
  // Vite writes each into every module's `import.meta.env`, in `storybook dev` and a build.
  expect(config().define).toEqual({
    "import.meta.env.CUCUMBER_PARALLEL": '"true"',
    "import.meta.env.CUCUMBER_TOTAL_WORKERS": '"1"',
    "import.meta.env.CUCUMBER_WORKER_ID": '"1"',
  });
});

describe("`storybook dev`: the dev server's watcher", () => {
  /** The preview plugin, as `viteFinal` gives it to Storybook's Vite. */
  const previewPlugin = async () => {
    vi.stubEnv("VITEST", "");
    const config = await viteFinal({}, options);
    vi.unstubAllEnvs();
    return config.plugins?.at(-1) as Plugin;
  };

  /** A dev server: its watcher an event emitter, its client graph's modules by id. */
  const devServer = (ids: string[]) => {
    const watcher = new EventEmitter();
    const modules = new Map(ids.map((id) => [id, { id }]));
    const invalidateModule = vi.fn();
    const reloadModule = vi.fn(() => Promise.resolve());
    const server = {
      watcher,
      ws: { on: vi.fn() },
      environments: {
        client: {
          reloadModule,
          moduleGraph: {
            idToModuleMap: modules,
            invalidateModule,
            getModuleById: (id: string) => modules.get(id),
            getModulesByFile: (file: string) => {
              const module = modules.get(file);
              return module ? new Set([module]) : undefined;
            },
          },
        },
      },
      config: { logger: { error: vi.fn() } },
    };
    return { server, watcher, invalidateModule, reloadModule };
  };

  const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

  test("a support file added: the support module reloaded (the page with it), no feature module made again; the same list: nothing", async () => {
    const plugin = await previewPlugin();
    const feature = path.join(project, "src/Login.feature");
    const { server, watcher, invalidateModule, reloadModule } = devServer([
      previewSupportId,
      feature,
      path.join(project, "src/Login.stories.ts"),
    ]);
    (plugin.configureServer as (server: unknown) => void)(server);
    // The page is served the list.
    await (plugin.load as (this: unknown, id: string) => Promise<unknown>).call(
      {},
      previewSupportId,
    );
    const added = path.join(project, "steps/more.ts");
    writeFileSync(added, "");
    try {
      watcher.emit("add", added);
      await settled();
      expect(invalidateModule.mock.calls.map(([{ id }]) => id)).toEqual([]);
      // The support module's own hot update reloads the page.
      expect(reloadModule.mock.calls).toEqual([[{ id: previewSupportId }]]);
      watcher.emit("add", path.join(project, "src/Other.ts"));
      await settled();
      expect(reloadModule).toHaveBeenCalledTimes(1);
    } finally {
      // Deleted as the watcher would report it: the kept list of support files follows.
      rmSync(added);
      watcher.emit("unlink", added);
      await settled();
    }
  });

  test("a feature's stories file changed where its stories are: the feature's modules reloaded, nothing on disk; the stories file touched, saved as it was, or a comment edited: nothing", async () => {
    const plugin = await previewPlugin();
    const feature = path.join(project, "src/Login.feature");
    // The feature's stories module made (its stories file recorded).
    await (
      plugin.transform as (
        this: unknown,
        code: string,
        id: string,
      ) => Promise<unknown>
    ).call({}, "", feature);
    const old = new Date("2020-01-01T00:00:00Z");
    utimesSync(feature, old, old);
    const featureId = feature.replaceAll("\\", "/");
    const { server, watcher, reloadModule } = devServer([featureId]);
    (plugin.configureServer as (server: unknown) => void)(server);
    // Another file: nothing reloaded.
    watcher.emit("change", path.join(project, "src/Page.tsx"));
    await settled();
    expect(reloadModule).not.toHaveBeenCalled();
    // Its stories file with the text it had (touched, or saved as it was): not a change.
    const storiesFile = path.join(project, "src/Login.stories.ts");
    watcher.emit("change", storiesFile);
    await settled();
    expect(reloadModule).not.toHaveBeenCalled();
    // A comment edited, its stories the same: nothing.
    const stories = readFileSync(storiesFile, "utf8");
    writeFileSync(storiesFile, `${stories}\n// edited\n`);
    try {
      watcher.emit("change", storiesFile);
      await settled();
      expect(reloadModule).not.toHaveBeenCalled();
      // Its title another: the feature's modules.
      writeFileSync(
        storiesFile,
        stories.replace('"Cucumber/Login"', '"Cucumber/Sign in"'),
      );
      watcher.emit("change", storiesFile);
      await settled();
      expect(reloadModule.mock.calls).toEqual([[{ id: featureId }]]);
      expect(statSync(feature).mtime > old).toBe(false);
    } finally {
      writeFileSync(storiesFile, stories);
      watcher.emit("change", storiesFile);
      await settled();
    }
  });
});

describe("the features map (`featuresOf`'s, in Storybook's preview)", () => {
  // Storybook's working directory: the project's folder, as `storybook dev` run there (the map's
  // keys are Storybook's import paths, from it).
  beforeEach(() => {
    vi.spyOn(process, "cwd").mockReturnValue(project);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("the placeholder's import is the map's own id; the map: each stories file's linked features, each one's text written in", async () => {
    vi.stubEnv("VITEST", "");
    const config = await viteFinal({}, options);
    vi.unstubAllEnvs();
    const plugin = config.plugins?.at(-1) as Plugin;
    // Storybook's index links each feature (Login.feature on Login.stories.ts).
    const indexer = (await experimental_indexers([], options))[0];
    await inStorybook(async () =>
      indexer?.createIndex(path.join(project, "src/Login.feature"), {
        makeTitle,
      }),
    );
    const placeholder = ownModule("worker/storybook/featuresMap");
    const resolveId = plugin.resolveId as (
      this: unknown,
      source: string,
      importer?: string,
    ) => Promise<string | undefined>;
    expect(
      await resolveId.call(
        { resolve: () => Promise.resolve({ id: placeholder }) },
        "./featuresMap",
        ownModule("worker/storybook/features"),
      ),
    ).toBe(featuresMapId);
    const addWatchFile = vi.fn();
    const code = await (
      plugin.load as (this: unknown, id: string) => Promise<string>
    ).call({ addWatchFile }, featuresMapId);
    expect(code).toContain('"./src/Login.stories.ts": [');
    expect(code).toContain('"fileName": "./src/Login.feature"');
    expect(code).toContain(
      JSON.stringify(
        readFileSync(path.join(project, "src/Login.feature"), "utf8"),
      ),
    );
    expect(code).not.toContain("?raw");
    // No watch file: the dev server reloads the map itself (`devWatch.ts`).
    expect(addWatchFile).not.toHaveBeenCalled();
  });

  test("Storybook run from another folder (a monorepo's root, `-c packages/ui/.storybook`): the map's paths are Storybook's, from there", async () => {
    vi.spyOn(process, "cwd").mockReturnValue(path.dirname(project));
    vi.stubEnv("VITEST", "");
    const config = await viteFinal({}, options);
    vi.unstubAllEnvs();
    const plugin = config.plugins?.at(-1) as Plugin;
    const indexer = (await experimental_indexers([], options))[0];
    await inStorybook(async () =>
      indexer?.createIndex(path.join(project, "src/Login.feature"), {
        makeTitle,
      }),
    );
    const code = await (
      plugin.load as (this: unknown, id: string) => Promise<string>
    ).call({ addWatchFile: vi.fn() }, featuresMapId);
    const folder = path.basename(project);
    expect(code).toContain(`"./${folder}/src/Login.stories.ts": [`);
    expect(code).toContain(`"fileName": "./${folder}/src/Login.feature"`);
  });

  test("a feature file deleted: it leaves the map (an import of it would fail the preview)", async () => {
    vi.stubEnv("VITEST", "");
    const config = await viteFinal({}, options);
    vi.unstubAllEnvs();
    const plugin = config.plugins?.at(-1) as Plugin;
    const load = plugin.load as (this: unknown, id: string) => Promise<string>;
    const gone = path.join(project, "src/Gone.feature");
    writeFileSync(
      gone,
      'Feature: Gone\n  Background:\n    Given the stories of "./Gone.stories.ts"\n  Scenario: A\n    Given the "LogIn" story\n',
    );
    writeFileSync(
      path.join(project, "src/Gone.stories.ts"),
      'export default { title: "Gone" };\nexport const LogIn = {};\n',
    );
    const indexer = (await experimental_indexers([], options))[0];
    await inStorybook(async () => indexer?.createIndex(gone, { makeTitle }));
    const context = { addWatchFile: vi.fn() };
    expect(await load.call(context, featuresMapId)).toContain(
      "./src/Gone.feature",
    );
    // Deleted, the watcher's event not there yet: as the plans read it.
    rmSync(gone);
    expect(await load.call(context, featuresMapId)).toContain(
      "./src/Gone.feature",
    );
    // The watcher's event: forgotten, not in the map any more.
    const watcher = new EventEmitter();
    (plugin.configureServer as (server: unknown) => void)({
      watcher,
      ws: { on: vi.fn(), send: vi.fn() },
      environments: {
        client: {
          moduleGraph: {
            idToModuleMap: new Map(),
            invalidateModule: vi.fn(),
            getModuleById: () => undefined,
          },
        },
      },
      config: { logger: { error: vi.fn() } },
    });
    watcher.emit("unlink", gone);
    expect(await load.call(context, featuresMapId)).not.toContain(
      "./src/Gone.feature",
    );
    rmSync(path.join(project, "src/Gone.stories.ts"));
  });
});

test("the server channel hook: feature files whose index entries are out of date are invalidated in Storybook's index generator (by their paths from the working directory) once no index is being built, then the channel's event sent; the channel given back", async () => {
  const dir = path.join(project, "channel", ".storybook");
  const invalidated: [string, boolean][] = [];
  const emitted: string[] = [];
  const asked: string[] = [];
  const channel = { emit: (event: string) => emitted.push(event) };
  /** Ends the index build in progress. */
  let built = (): void => undefined;
  const generator = {
    invalidate: (importPath: string, removed: boolean) =>
      invalidated.push([importPath, removed]),
    getIndexAndStats: () =>
      new Promise<void>((resolve) => {
        built = resolve;
      }),
  };
  const options = {
    configDir: dir,
    vitestCucumber: { import: [] },
    presets: {
      apply: (name: string) => {
        asked.push(name);
        return Promise.resolve(generator);
      },
    },
  };
  type Hook = typeof experimental_serverChannel;
  expect(
    await experimental_serverChannel(
      channel as unknown as Parameters<Hook>[0],
      options as unknown as Parameters<Hook>[1],
    ),
  ).toBe(channel);
  // The generator asked for as it starts, its builds followed; nothing out of date: nothing invalidated.
  expect(asked).toEqual(["storyIndexGenerator"]);
  const channelProject = projectOf(options as unknown as PresetOptions);
  await channelProject.indexOutOfDate([]);
  expect({ invalidated, emitted }).toEqual({ invalidated: [], emitted: [] });
  // An index being built: the invalidations wait for it to end.
  const building = generator.getIndexAndStats();
  const told = channelProject.indexOutOfDate([
    path.join(process.cwd(), "src", "A.feature"),
    path.join(process.cwd(), "features", "b", "B.feature"),
  ]);
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect({ invalidated, emitted }).toEqual({ invalidated: [], emitted: [] });
  built();
  await building;
  await told;
  expect(asked).toEqual(["storyIndexGenerator"]);
  expect(invalidated).toEqual([
    ["./src/A.feature", false],
    ["./features/b/B.feature", false],
  ]);
  expect(emitted).toEqual(["storyIndexInvalidated"]);
});
