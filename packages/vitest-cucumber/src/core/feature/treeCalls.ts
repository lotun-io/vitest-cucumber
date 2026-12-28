// A feature file's test tree written as calls into the feature file's own text (`magic-string`, so
// its map gives each call its Gherkin line and column): a suite a `describe(name, () => {` on its
// line, its children inside, its `});` on its last child's line; a test a call of its own; every
// other line emptied, its newline kept. What defines the functions called (the module's prelude)
// first on the feature's line, before its `describe`: written over the feature's text there, so it's
// mapped to the `Feature:` keyword too (a prepended text has no mapping: a frame of a call in it, the
// file's `beforeAll` and `afterAll` the prelude declares, is nowhere in the feature file). What
// Vitest's static collection reads (`vitest list`: the calls named `describe` and `…Test`, their
// names, their places through the module's map), and what declares the tests as the module runs.
// Main only.
import MagicString from "magic-string";
import type { FeatureSuite, FeatureTest } from "../../types/feature.ts";

/** A line's calls, written from its first one's column (its Gherkin keyword's). */
interface LineCalls {
  column: number;
  calls: string[];
}

/** How a suite's call is written (opening its body: `… () => {`), and a test's. */
interface TreeCalls {
  describe: (suite: FeatureSuite) => string;
  test: (test: FeatureTest) => string;
}

/** The calls of `suite`'s children, each on its line; the last line of them. */
const childCalls = (
  suite: FeatureSuite,
  calls: TreeCalls,
  lines: Map<number, LineCalls>,
): number => {
  const add = (line: number, column: number, call: string) => {
    const at = lines.get(line);
    if (at) {
      at.calls.push(call);
    } else {
      lines.set(line, { column, calls: [call] });
    }
  };
  let last = suite.line;
  for (const child of suite.children) {
    if ("children" in child) {
      add(child.line, child.column, calls.describe(child));
      const end = childCalls(child, calls, lines);
      add(end, child.column, "});");
      last = Math.max(last, end);
    } else {
      add(child.line, child.column, calls.test(child));
      last = Math.max(last, child.line);
    }
  }
  return last;
};

/**
 * `content` (a feature file's text, as `tree` was made from it) as `tree`'s calls, `prelude` (what
 * defines the functions called: statements, each ending with `;`), if given, first on the feature's
 * line (its `Feature:` keyword's, else the first).
 */
export const treeCalls = ({
  content,
  tree,
  prelude,
  calls,
}: {
  content: string;
  tree: FeatureSuite;
  prelude?: string;
  calls: TreeCalls;
}): MagicString => {
  // The prelude and the feature's own suite (none if it has no name: its children are the file's),
  // then its children's.
  const lines = new Map<number, LineCalls>();
  const featureCalls = [
    ...(prelude === undefined ? [] : [prelude]),
    ...(tree.name === "" ? [] : [calls.describe(tree)]),
  ];
  if (featureCalls.length > 0) {
    lines.set(tree.line, { column: tree.column, calls: featureCalls });
  }
  if (tree.name === "") {
    childCalls(tree, calls, lines);
  } else {
    const end = childCalls(tree, calls, lines);
    lines.get(end)?.calls.push("});");
  }
  // JavaScript's other line ends, none of Gherkin's: `magic-string` would count them, so the map's
  // lines after one would be off.
  const code = new MagicString(
    content.replace(/[\u2028\u2029]|\r(?!\n)/g, " "),
  );
  let start = 0;
  for (const [index, text] of content.split("\n").entries()) {
    const end = start + text.length;
    const at = lines.get(index + 1);
    if (at) {
      const keyword = Math.min(start + at.column - 1, end);
      if (keyword > start) {
        code.remove(start, keyword);
      }
      if (end > keyword) {
        code.overwrite(keyword, end, at.calls.join(" "));
      } else {
        code.appendLeft(keyword, at.calls.join(" "));
      }
    } else if (end > start) {
      code.remove(start, end);
    }
    start = end + 1;
  }
  return code;
};
