import path from "node:path";
import { expect, test } from "vitest";
import type { Reporter, TestProject } from "vitest/node";
import { frameLookup, servedFramesReporter } from "../servedFrames.ts";

type Lookup = (id: string) => string;

/** A project's folder, a file in it, one of a package above it, as Safari's stack has it. */
const root = "/repo/app";
const own = "/features/steps.ts";
const above = "/repo/node_modules/prices/index.js";

/** Vitest's own lookup: a file in the project's folder, else the path as it is. */
const vitestLookup: Lookup = (id) =>
  id === own ? path.posix.join(root, id) : id;

/**
 * A project in browser `name`, its server serving the package's file with a query; its frames: each
 * stack's text looked up. `lookup`: Vitest's own, `undefined` where it isn't any more.
 */
const projectIn = (name: string, lookup: Lookup | undefined = vitestLookup) => {
  const served = new Map([[above, new Set([{ id: `${above}?v=1` }])]]);
  const browser = {
    parent: { stackTraceOptions: { getUrlId: lookup } },
    vite: {
      environments: {
        client: {
          moduleGraph: { getModulesByFile: (file: string) => served.get(file) },
        },
      },
    },
    parseErrorStacktrace: (
      error: { stack: string; stacks?: unknown },
      { getUrlId = vitestLookup }: { getUrlId?: Lookup },
    ) => error.stacks ?? [{ file: getUrlId(error.stack) }],
  };
  return {
    config: { browser: { name } },
    browser,
  } as unknown as TestProject & {
    browser: NonNullable<TestProject["browser"]>;
  };
};

/** The errors of a feature file of `project`, a test's, its suite's and its own, told to its reporter. */
const report = (
  project: TestProject,
  {
    errors,
    moduleId = "/repo/app/a.feature",
  }: {
    errors: object[];
    moduleId?: string;
  },
) => {
  const reporter = servedFramesReporter(project) as Required<Reporter>;
  const [ofTest, ofSuite, ofFile] = errors;
  const module = { project, moduleId, errors: () => [ofFile] };
  reporter.onTestCaseResult({
    module,
    result: () => ({ errors: [ofTest] }),
  } as never);
  reporter.onTestSuiteResult({ module, errors: () => [ofSuite] } as never);
  reporter.onTestModuleEnd(module as never);
};

/** An error as Vitest reports it: parsed, its frame the built file's. */
const parsedError = (cause?: unknown) => ({
  stack: above,
  stacks: [{ file: above }],
  cause,
});

const source = [{ file: `${above}?v=1` }];

test("the lookup: Vitest's own first, then the file at the whole path, else what Vitest's gave", () => {
  const { getUrlId } = frameLookup(projectIn("webkit").browser);
  expect(getUrlId?.(own)).toBe("/repo/app/features/steps.ts");
  expect(getUrlId?.(above)).toBe(`${above}?v=1`);
  expect(getUrlId?.("/nowhere.js")).toBe("/nowhere.js");
});

test("Vitest's lookup not where it was: none of ours, Vitest uses its own", () => {
  const { browser } = projectIn("webkit");
  Object.assign(browser, { parent: undefined });
  expect(frameLookup(browser)).toEqual({});
});

test.for(["webkit", "safari"])(
  "in %s, a feature file's errors parsed again: a test's, a suite's, the file's",
  (name) => {
    const errors = [parsedError(), parsedError(), parsedError()];
    report(projectIn(name), { errors });
    expect(errors.map(({ stacks }) => stacks)).toEqual([
      source,
      source,
      source,
    ]);
  },
);

test("each cause too, one that leads back to its error once, one that isn't an error left alone", () => {
  const circular = parsedError();
  circular.cause = parsedError(circular);
  const text = parsedError("closed");
  report(projectIn("webkit"), { errors: [circular, text, parsedError()] });
  expect(circular.stacks).toEqual(source);
  expect(circular.cause).toMatchObject({ stacks: source });
  expect(text).toMatchObject({ stacks: source, cause: "closed" });
});

test("another test file of the project: its errors as Vitest parsed them", () => {
  const errors = [parsedError(), parsedError(), parsedError()];
  report(projectIn("webkit"), { errors, moduleId: "/repo/app/a.test.ts" });
  expect(errors[0]?.stacks).toEqual([{ file: above }]);
});

test("a browser whose stacks have the query: no reporter", () => {
  expect(servedFramesReporter(projectIn("chromium"))).toBeUndefined();
  expect(servedFramesReporter(projectIn("firefox"))).toBeUndefined();
});
