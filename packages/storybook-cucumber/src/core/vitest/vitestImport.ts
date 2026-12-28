// Storybook: the addon's story tests of a feature file's stories module
// (`../stories/featureStoriesModule.ts`), as its transform generates them after the module's own
// code, handed to the plugin's runtime, two edits (`magic-string`, with the code's map).
//
// The addon puts its two imports first (`import { test as _test, expect as _expect } from "vitest"`,
// `import { testStory as _testStory, convertToFilePath } from "<its test utilities>"`); both are
// taken from the module's own runtime instead (`../stories/featureRuntimeModule.ts`: Vitest's
// exports with `cucumberTests`'s `test`, which collects each scenario's story test instead of
// declaring it, and `testStory`, `../../worker/vitest/cucumberTests.ts`), destructured into the
// addon's names right after the runtime's last line (`runtimeLine`: before it, the runtime isn't
// made yet), which the addon keeps as written (it edits the module, `magic-string`). The
// feature's own calls, written before the addon's (`describe`, `storyTest`), are its tests, each
// running the story test collected for its line. A destructured `_test` is also no test to Vitest's
// static collection (`vitest list` reads calls by name: an imported `test` would be listed next to
// the feature's own). Only the Vitest import that has `test` (the addon's), only a named import of
// the test utilities (the runtime's is a namespace's). Every
// story left out by its tags, the addon declares no story test, but a skipped suite of its own
// (`_describe.skip("No valid tests found")`, `_describe` its Vitest import's `describe`), dropped:
// the feature's own tests are each scenario's, skipped. Story tests without either import, or
// without the runtime's line, are the feature file's error: the addon's output changed (the docs'
// "Updating Storybook"). So is no `testStory` without that skipped suite: its scenarios would be
// skipped, the addon's own tests passing with no step run. All of it is found in the module as parsed
// (`oxc-parser`), never in its text: the feature's own is in it (its Gherkin, its title). A
// feature that can't be made has no runtime: its module's Vitest import stays Vitest's.
//
// The module's code is put below the feature file's last line (as many empty lines before it as
// the feature has). An error's first frame is its step's line in the feature file
// (the plugin's `worker/errors/stacks.ts`), which here is the test file itself: Vitest's page
// takes it for a place in this module and maps it. A feature module in node and browser mode has
// nothing on a step's line, so the frame stays; the addon prints the module again, its lines
// its own, and a step's line could be a mapped call's (the scenario's line printed for its
// step). Past the feature's last line no step has one. Main only.
import MagicString from "magic-string";
import { type EcmaScriptModule, parseSync, type Program } from "oxc-parser";
import { locatedError } from "../utils/errors.ts";

/** A module's import, as the parser lists it. */
type ModuleImport = EcmaScriptModule["staticImports"][number];

/** The import from `source` among `imports` that has the name `named`: where it is, its names. */
const importOf = (
  imports: readonly ModuleImport[],
  source: string,
  named: string,
) => {
  for (const { start, end, moduleRequest, entries } of imports) {
    const names = entries.map(({ importName, localName }) => ({
      imported: importName.name ?? "default",
      local: localName.value,
    }));
    if (
      moduleRequest.value === source &&
      names.some(({ imported }) => imported === named)
    ) {
      return { start, end, names };
    }
  }
  return undefined;
};

/** An import's name (`test as _test`) as a destructuring's property (`test: _test`). */
const propertyOf = ({
  imported,
  local,
}: {
  imported: string;
  local: string;
}) => (imported === local ? local : `${imported}: ${local}`);

/** Whether `statement` is a call of `<name>.skip(…)`. */
const isSkipOf = (statement: Program["body"][number], name: string) => {
  if (
    statement.type !== "ExpressionStatement" ||
    statement.expression.type !== "CallExpression"
  ) {
    return false;
  }
  const { callee } = statement.expression;
  return (
    callee.type === "MemberExpression" &&
    callee.object.type === "Identifier" &&
    callee.object.name === name &&
    callee.property.type === "Identifier" &&
    callee.property.name === "skip"
  );
};

/** The error of story tests the addon wrote otherwise than expected (`why`). */
const unexpectedError = (file: string, why: string) =>
  locatedError(
    `Storybook's story tests aren't written as the addon expects, your Storybook may be newer than the addon supports (${why})`,
    { file, line: 1, column: 1 },
  );

/**
 * `code` (the addon's output for feature file `file`'s stories module) with the addon's imports of
 * Vitest (the one that has `test`) and of `testUtils` taken from the module's runtime, after its
 * `runtimeLine` (without story tests, every story left out by its tags, its skipped suite
 * dropped), below `lines` empty lines (the feature file's number of lines), and its source map.
 */
export const vitestFromFeature = ({
  code,
  file,
  testUtils,
  runtimeLine,
  lines,
}: {
  code: string;
  /** The feature file (its error's place). */
  file: string;
  testUtils: string;
  runtimeLine: string;
  lines: number;
}) => {
  const s = new MagicString(code);
  const parsed = parseSync(file, code, { lang: "js", sourceType: "module" });
  const { staticImports } = parsed.module;
  const utils = importOf(staticImports, testUtils, "testStory");
  const vitest = importOf(staticImports, "vitest", "test");
  const runtime = code.indexOf(runtimeLine);
  if (utils && !vitest) {
    throw unexpectedError(file, 'no `test` imported from "vitest"');
  }
  if (utils && runtime === -1) {
    throw unexpectedError(file, "the stories module's own code not kept");
  }
  if (!utils) {
    const describe = vitest?.names.find(
      ({ imported }) => imported === "describe",
    );
    // The syntax tree is made as it's read (`program`): only here, where every story is left out.
    const suite =
      describe &&
      parsed.program.body.find((statement) =>
        isSkipOf(statement, describe.local),
      );
    if (suite) {
      s.remove(suite.start, suite.end);
    } else if (runtime !== -1) {
      throw unexpectedError(
        file,
        `no \`testStory\` imported from "${testUtils}"`,
      );
    }
  }
  // A feature that can't be made has no runtime: its Vitest import stays.
  const taken =
    runtime === -1
      ? []
      : [
          vitest && {
            ...vitest,
            from: "__storybookCucumberFeatureModule.vitest",
          },
          utils && { ...utils, from: "__storybookCucumberFeatureModule" },
        ].filter((found) => found !== undefined);
  for (const { start, end } of taken) {
    s.remove(start, end);
  }
  if (taken.length > 0) {
    s.appendLeft(
      runtime + runtimeLine.length,
      taken
        .map(
          ({ names, from }) =>
            `\nconst { ${names.map(propertyOf).join(", ")} } = ${from};`,
        )
        .join(""),
    );
  }
  s.prepend("\n".repeat(lines));
  return {
    code: s.toString(),
    map: s.generateMap({
      source: file,
      includeContent: true,
      hires: "boundary",
    }),
  };
};
