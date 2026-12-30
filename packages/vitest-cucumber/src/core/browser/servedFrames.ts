// A Safari page's frames in a file outside the project's folder (a package's in a monorepo's
// `node_modules`), mapped to their source as another browser's: Vitest's bug
// (`docs/content/developers/issues.mdx` 60). Safari's stacks leave out a file's query (Vite serves a
// package's with `?v=…`), so Vitest looks for the file by its path, but in the project's folder
// alone: a file outside it isn't found, its frame stays the built file's. Here Vitest's own lookup
// (its `getUrlId`, no public one: read from its browser server), then the file's whole path. For what
// the plugin has parsed itself (`./locate.ts`), and, by a reporter, for a feature file's errors, which
// Vitest has parsed by then: parsed again, each cause too, before anything prints them. To drop once
// Vitest has fixed it. Main only.
import type { Reporter, TestProject } from "vitest/node";
import { isFeatureFile } from "../utils/featureFile.ts";

type ProjectBrowser = NonNullable<TestProject["browser"]>;

/** How a page's stack is parsed (`parseStacktrace`'s options). */
type ParserOptions = NonNullable<
  Parameters<ProjectBrowser["parseErrorStacktrace"]>[1]
>;

/** An error as Vitest reports a test's. */
type ReportedError = Parameters<ProjectBrowser["parseErrorStacktrace"]>[0];

/** What Vitest's types leave out: the browser server its projects share, and its own lookup. */
interface BrowserInternals {
  parent?: { stackTraceOptions?: Pick<ParserOptions, "getUrlId"> };
}

/**
 * `parseStacktrace`'s lookup of a frame's module in `browser`: Vitest's own, then the module of the
 * file at the frame's whole path. None if Vitest's isn't where it was: it then uses its own.
 */
export const frameLookup = (
  browser: ProjectBrowser,
): Pick<ParserOptions, "getUrlId"> => {
  const own = (browser as BrowserInternals).parent?.stackTraceOptions?.getUrlId;
  if (!own) {
    return {};
  }
  return {
    getUrlId: (id) => {
      const found = own(id);
      if (found !== id) {
        return found;
      }
      const { moduleGraph } = browser.vite.environments.client;
      const [served] = moduleGraph.getModulesByFile(id) ?? [];
      return served?.id ?? found;
    },
  };
};

/** The browsers whose stacks have no query, by their name in Playwright and in WebdriverIO. */
const withoutQueries = ["webkit", "safari"];

/**
 * The reporter parsing the errors of `project`'s feature files again (`frameLookup`), if its browser
 * is Safari: a test's, a hook's (its suite's or its file's).
 */
export const servedFramesReporter = (
  project: TestProject,
): Reporter | undefined => {
  if (!withoutQueries.includes(project.config.browser.name)) {
    return undefined;
  }
  const parseAgain = (
    file: { project: TestProject; moduleId: string },
    errors: readonly ReportedError[] = [],
  ) => {
    const { browser } = project;
    if (!browser || file.project !== project || !isFeatureFile(file.moduleId)) {
      return;
    }
    const options = {
      frameFilter: project.config.onStackTrace,
      ...frameLookup(browser),
    };
    const parsed = new Set<unknown>();
    const parse = (error: unknown): void => {
      // A cause may be any value, or lead back to its error.
      if (typeof error !== "object" || error === null || parsed.has(error)) {
        return;
      }
      parsed.add(error);
      const reported = error as ReportedError;
      // A copy without the frames it has: Vitest gives those back.
      reported.stacks = browser.parseErrorStacktrace(
        { ...reported, stacks: undefined },
        options,
      );
      parse(reported.cause);
    };
    errors.forEach(parse);
  };
  return {
    onTestCaseResult: (test) => {
      parseAgain(test.module, test.result().errors);
    },
    onTestSuiteResult: (suite) => {
      parseAgain(suite.module, suite.errors());
    },
    onTestModuleEnd: (module) => {
      parseAgain(module, module.errors());
    },
  };
};
