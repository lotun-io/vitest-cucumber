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
// the test utilities (the runtime's is a namespace's). Story tests without either, or without the
// runtime's line, fail: the addon's output changed (`CLAUDE.md`, "Updating Storybook"). Every
// story left out by its tags, the addon declares no story test, but a skipped suite of its own
// (`No valid tests found`), dropped: the feature's own tests are each scenario's, skipped. A
// feature that can't be made has no runtime: its module's Vitest import stays Vitest's.
//
// The module's code is put below the feature file's last line (as many empty lines before it as
// the feature has). An error's first frame is its step's line in the feature file
// (the plugin's `worker/errors/stacks.ts`), which here is the test file itself: Vitest's page
// takes it for a place in this module and maps it. A feature module in node and browser mode has
// nothing on a step's line, so the frame stays; the addon prints the module again, its lines
// its own, and a step's line could be a mapped call's (the scenario's line printed for its
// step). Past the feature's last line no step has one.
import MagicString from "magic-string";
import { locatedError } from "../utils/errors.ts";

/** The addon's suite of a stories module without story tests (every story left out by its tags). */
const noTestsSuite = /\b[\w$]+\.skip\(\s*["']No valid tests found["']\s*\);?/;

/** `test as _test` as a destructuring's property (`test: _test`). */
const propertyOf = (specifier: string) => {
  const [imported = "", local] = specifier.split(/\s+as\s+/);
  return local ? `${imported}: ${local}` : imported;
};

/** `text` as a regular expression's literal text. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * The named import from `source` in `code` with a specifier `named` (its first): where it is, its
 * specifiers.
 */
const namedImportOf = (code: string, source: string, named: string) => {
  const pattern = new RegExp(
    String.raw`import\s*\{([^}]*)\}\s*from\s*["']${literal(source)}["'];?`,
    "g",
  );
  for (const match of code.matchAll(pattern)) {
    const specifiers = (match[1] ?? "")
      .split(",")
      .map((specifier) => specifier.trim())
      .filter(Boolean);
    if (
      specifiers.some(
        (specifier) => propertyOf(specifier).split(":")[0] === named,
      )
    ) {
      return {
        start: match.index,
        end: match.index + match[0].length,
        specifiers,
      };
    }
  }
  return undefined;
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
  const utils = namedImportOf(code, testUtils, "testStory");
  const vitest = namedImportOf(code, "vitest", "test");
  const runtime = code.indexOf(runtimeLine);
  if (utils && !vitest) {
    throw unexpectedError(file, 'no `test` imported from "vitest"');
  }
  if (utils && runtime === -1) {
    throw unexpectedError(file, "the stories module's own code not kept");
  }
  if (!utils) {
    const none = noTestsSuite.exec(code);
    if (none) {
      s.remove(none.index, none.index + none[0].length);
    }
  }
  // A feature that can't be made has no runtime: its Vitest import stays.
  const taken =
    runtime === -1
      ? []
      : [
          vitest && { ...vitest, from: "__cucumberFeatureModule.vitest" },
          utils && { ...utils, from: "__cucumberFeatureModule" },
        ].filter((found) => found !== undefined);
  for (const { start, end } of taken) {
    s.remove(start, end);
  }
  if (taken.length > 0) {
    s.appendLeft(
      runtime + runtimeLine.length,
      taken
        .map(
          ({ specifiers, from }) =>
            `\nconst { ${specifiers.map(propertyOf).join(", ")} } = ${from};`,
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
