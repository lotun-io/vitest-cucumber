// Storybook's preview's Vite plugin (Storybook's own process: `storybook dev`, `storybook build`;
// the preset's `viteFinal` adds it, `../preset.ts`). A feature file (one of Storybook's `stories`)
// is its stories module (`../stories/featureStories.ts`: its stories file's meta, a story per
// scenario), the same as story tests'; the feature module it imports gives its feature to the
// preview's runtime (`../stories/featureRuntimeModule.ts`'s `previewFeatureModule`); the support
// module, the placeholder's import (`./supportModule.ts`), the support files and the run. A
// feature that can't be made, or support files that can't be listed, are thrown: a build stops,
// `storybook dev` shows the error (Storybook's indexer has thrown the feature's already,
// `./indexer.ts`). The page's packages as browser mode's (the plugin's `browserDependencies`
// pre-bundled at startup, Storybook's highlighter too, the plugin and the addon never, one copy of
// each module; the support
// files named to Vite's scanner, the `import` globs from the project's root, Storybook's Vite root
// being its own: `./rootedGlob.ts`), the plugin's and the addon's folders served. The features map,
// the placeholder's import (`./featuresModule.ts`), each stories file's features for its docs page. In `storybook dev`,
// the page's support code calls located by the dev server (`../../worker/preview/devServer.ts`), and
// its watcher's events followed (`./devWatch.ts`).
// Main only.
import {
  browserDependencies,
  browserExcluded,
  devServerLocate,
  pluginRoot,
} from "@lotun/vitest-cucumber/internal/core";
import type { Plugin, ViteDevServer } from "vite";
import {
  type Answered,
  type Asked,
  type DevServerRequest,
  type DevServerRequests,
  eventsOf,
} from "../../utils/devServerRequests.ts";
import { packageName } from "../../utils/packageName.ts";
import { slash } from "../../utils/slash.ts";
import { type PresetOptions, projectOf } from "../project.ts";
import {
  featureFileOfModule,
  featureModuleIdOf,
  isFeatureModule,
  previewFeatureModule,
} from "../stories/featureRuntimeModule.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { ownRoot } from "../utils/ownModule.ts";
import { type IndexGenerator, watchDevServer } from "./devWatch.ts";
import {
  featuresMapId,
  isFeaturesMap,
  mayBeFeaturesMap,
} from "./featuresModule.ts";
import { rootedGlob } from "./rootedGlob.ts";
import {
  isPreviewSupport,
  mayBePreviewSupport,
  previewSupportId,
  supportModuleCode,
} from "./supportModule.ts";

/**
 * Answers the page's requests `kind` on dev server `server` with `answer`: always (its error sent
 * back: a handler's throw would only be logged here, the page waiting).
 */
const answerPage = <K extends DevServerRequest>(
  server: ViteDevServer,
  kind: K,
  answer: (
    request: Asked<K>,
  ) => Promise<DevServerRequests[K]["answer"]> | DevServerRequests[K]["answer"],
) => {
  const { asked, answered } = eventsOf(kind);
  server.ws.on(asked, (request: Asked<K>, client) => {
    void Promise.resolve(request)
      .then(answer)
      .then(
        (value): Answered<K> => ({ id: request.id, answer: value }),
        (error: unknown): Answered<K> => ({
          id: request.id,
          error: String(error),
        }),
      )
      .then((response) => {
        client.send(answered, response);
      });
  });
};

/**
 * Storybook's highlighter module (the docs block's, `../../worker/blocks/highlighter.ts`, the
 * addon's `/blocks`, which isn't pre-bundled): pre-bundled at startup with addon-docs' blocks, so
 * both have one copy of it (the language registered on the one `Source` draws with) and the first
 * docs page doesn't find it as a new dependency (Vite optimizing it then reloads the page).
 */
const highlighterModule = "storybook/internal/components";

/** The preview's Vite plugin, for the Storybook project of `options`. */
export const previewPlugin = (options: PresetOptions): Plugin => {
  const project = projectOf(options);
  const { root, configuration, plans, storybookPlans, featuresMap } = project;
  const { dryRun, strict, worldParameters } = configuration;
  const runOptions = { dryRun, strict, worldParameters };
  /** Whether Vite builds (`storybook build`), not serves (`storybook dev`). */
  let building = false;
  /**
   * The project's root as the page has it: its path where it's read (`storybook dev`: a frame's
   * file), none in a static build (it's published: no path of the machine that built it).
   */
  const cwd = () => (building ? "." : root);

  return {
    name: "storybook-cucumber:preview",
    enforce: "pre",
    config: () => ({
      optimizeDeps: {
        include: [...browserDependencies, highlighterModule],
        exclude: [...browserExcluded, packageName],
        entries: configuration.import.map((glob) => rootedGlob(root, glob)),
      },
    }),
    configResolved: (config) => {
      building = config.command === "build";
      // The plugin's and the addon's folders served (their page modules loaded by path).
      for (const folder of [slash(pluginRoot), slash(ownRoot)]) {
        if (!config.server.fs.allow.includes(folder)) {
          config.server.fs.allow.push(folder);
        }
      }
    },
    // `storybook dev`: the page's support code calls located with the served modules' source maps
    // (the plugin's `devServerLocate`); the watcher's events followed, Storybook's index by its
    // `storyIndexGenerator` preset (internal: its `invalidate`).
    configureServer: (server) => {
      const locate = devServerLocate(server, root);
      answerPage(server, "locate", ({ stacks }) => locate(stacks));
      watchDevServer({
        server,
        project,
        indexGenerator: () =>
          options.presets.apply<IndexGenerator | undefined>(
            "storyIndexGenerator",
          ),
      });
    },
    async resolveId(source, importer) {
      const featureModule = featureModuleIdOf(source);
      if (featureModule) {
        return featureModule;
      }
      if (mayBeFeaturesMap(source)) {
        const resolved = await this.resolve(source, importer, {
          skipSelf: true,
        });
        if (resolved && isFeaturesMap(resolved.id)) {
          return featuresMapId;
        }
      }
      if (mayBePreviewSupport(source)) {
        const resolved = await this.resolve(source, importer, {
          skipSelf: true,
        });
        if (resolved && isPreviewSupport(resolved.id)) {
          return previewSupportId;
        }
      }
      return undefined;
    },
    async load(id) {
      if (isFeatureModule(id)) {
        const plan = await storybookPlans.storybookPlanOf(
          featureFileOfModule(id),
        );
        if ("error" in plan) {
          throw plan.error;
        }
        return previewFeatureModule({
          cwd: cwd(),
          uri: plan.uri,
          gherkin: plan.gherkin,
          options: runOptions,
        });
      }
      if (id === featuresMapId) {
        return featuresMap.load();
      }
      if (id === previewSupportId) {
        return supportModuleCode({
          supportFiles: await plans.supportFiles(),
          run: { cwd: cwd(), options: runOptions },
        });
      }
      return undefined;
    },
    // A feature file: its stories module.
    async transform(content, id) {
      if (id.startsWith("\0") || !isFeatureFile(id)) {
        return undefined;
      }
      const plan = await storybookPlans.storybookPlanOf(id, content);
      if ("error" in plan) {
        throw plan.error;
      }
      return { code: plan.stories.code, map: { mappings: "" } };
    },
  };
};
