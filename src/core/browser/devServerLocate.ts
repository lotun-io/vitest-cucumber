// Where a page's support code calls were made, on a Vite dev server Vitest doesn't run (Storybook's
// preview in `storybook dev`): each stack's first frame, mapped as Vitest maps a browser page's
// (`./locate.ts`: `project.browser.parseStacktrace`), here on the server's own module graph: each
// frame's module found by Vite (`getModuleByUrl`, its URL handling Vite's own; a `/@fs/` file, which
// the parser gives as its path, by `getModulesByFile`), asked first (it's async, the parser's
// lookups aren't), and its source map as Vitest finds it (a copy of `@vitest/browser` 5.1.2's
// `ParentBrowserProject` `getSourceMap`); none of Vitest's default ignored frames, from the
// project's root (a file outside it as it is). Main only.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { extractSourcemapFromFile } from "@vitest/utils/source-map/node";
import path from "node:path";
import type { TestProject } from "vitest/node";
import { slash } from "../../utils/slash.ts";
import { withoutQuery } from "../utils/withoutQuery.ts";

/**
 * Vite's dev server, as Vitest's types give it (a project's `vite`): the plugin has no dependency on
 * `vite` itself (its type declarations would name it).
 */
export type DevServer = TestProject["vite"];

/**
 * A copy of Vitest's `getSourceMap`: a module's source map (the one on disk if the pipeline's isn't
 * usable). The client environment's module graph, where Vitest's reads the server's mixed one
 * (Vite's backward-compatible graph): the same module's transform result.
 */
const sourceMapsOf = (vite: DevServer) => {
  const cache = new Map<string, unknown>();
  return (id: string) => {
    if (cache.has(id)) {
      return cache.get(id);
    }
    const result =
      vite.environments.client.moduleGraph.getModuleById(id)?.transformResult;
    const [filePath = id] = id.split("?");
    // The map on disk when the pipeline's isn't usable: a pre-bundled dependency's (its map resolves
    // into the optimizer's cache), or an empty one.
    if (
      result &&
      (!result.map ||
        result.map.mappings === "" ||
        filePath.startsWith(vite.config.cacheDir))
    ) {
      const extracted = extractSourcemapFromFile(result.code, filePath) as
        { map: unknown } | undefined;
      if (extracted || !result.map?.mappings) {
        cache.set(id, extracted?.map);
        return extracted?.map;
      }
    }
    return result?.map;
  };
};

/** The module id of a frame's file (its URL's path, or a `/@fs/` file's path), if Vite served it. */
const moduleIdOf = async (vite: DevServer, file: string) => {
  const graph = vite.environments.client.moduleGraph;
  const served = await graph.getModuleByUrl(file).catch(() => undefined);
  if (served?.id) {
    return served.id;
  }
  return (
    graph.getModulesByFile(withoutQuery(file))?.values().next().value?.id ??
    undefined
  );
};

/**
 * How a dev server maps `stacks`' frames (`parseStacktrace`'s options): each frame's module found
 * first (Vite's lookup is async, the parser's aren't), its source map then read as the parser asks.
 * Shared by the locator and the printer (`./devServerPrinter.ts`).
 */
export const devServerFrames =
  (vite: DevServer) =>
  async (
    stacks: readonly string[],
  ): Promise<{
    getUrlId: (file: string) => string;
    getSourceMap: (id: string) => unknown;
  }> => {
    const files = new Set(
      stacks.flatMap((stack) =>
        parseStacktrace(stack, { ignoreStackEntries: [] }).map(
          ({ file }) => file,
        ),
      ),
    );
    const moduleIds = new Map<string, string>();
    for (const file of files) {
      const moduleId = await moduleIdOf(vite, file);
      if (moduleId) {
        moduleIds.set(file, moduleId);
      }
    }
    return {
      getUrlId: (file) => moduleIds.get(file) ?? file,
      getSourceMap: sourceMapsOf(vite),
    };
  };

/** A dev server's locator: where each of `stacks`' first frame is, from `root` (`null`: nowhere). */
export const devServerLocate = (vite: DevServer, root: string) => {
  const framesOf = devServerFrames(vite);
  return async (
    stacks: readonly string[],
  ): Promise<(DefinitionLocation | null)[]> => {
    const mapping = await framesOf(stacks);
    return stacks.map((stack) => {
      const [first] = parseStacktrace(stack, {
        ignoreStackEntries: [],
        ...mapping,
      });
      if (!first) {
        return null;
      }
      const relative = path.relative(root, first.file);
      return {
        uri: slash(
          relative.startsWith("..") || path.isAbsolute(relative)
            ? first.file
            : relative,
        ),
        line: first.line,
        column: first.column,
      };
    });
  };
};
