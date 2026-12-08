// A feature file's test module. Its first line, before its own call, imports its mode's feature
// runtime and gives it the feature (its Gherkin, as plain data) and a function importing the
// support files; the runtime gives back the calls (`../../worker/vitest/feature.ts`). Every other
// line of the file is a line of the module: a suite's `describe`, a scenario's `scenarioTest`, else
// empty (`./treeCalls.ts`), so each call is on its Gherkin line. A feature file that doesn't parse
// (every parse error at its place), or has a tag that can't be read (`./gherkinTags.ts`, thrown at
// the tag): its error thrown, the plugin's, which its caller makes the module that fails with it
// (`../utils/failingModule.ts`).
import type { ParseError } from "@cucumber/messages";
import type {
  Feature,
  FeatureGherkin,
  RunOptions,
} from "../../types/feature.ts";
import { pluginError } from "../../utils/errors.ts";
import { importSupportCode } from "../support/importSupportCode.ts";
import { thrownAt } from "../utils/failingModule.ts";
import { stringify } from "../utils/stringify.ts";
import { tagError } from "./gherkinTags.ts";
import type { Plan } from "./plan.ts";
import { treeCalls } from "./treeCalls.ts";

/**
 * A parse error as the plugin lists it: Gherkin's message without its `(line:column): ` (when it's
 * the error's own place), the place on the line under it, from the root.
 */
const parseErrorText = (uri: string, { message, source }: ParseError) => {
  const { line, column } = source.location ?? {};
  if (line === undefined) {
    return `- ${message}`;
  }
  const where = column === undefined ? `${line}` : `${line}:${column}`;
  const own = `(${where}): `;
  return `- ${message.startsWith(own) ? message.slice(own.length) : message}\n  ${uri}:${where}`;
};

/**
 * `plan` (feature file `uri`'s), if its test module can be made: thrown, the plugin's error, if
 * the file doesn't parse (every parse error at its place) or has a tag that can't be read.
 */
export const checkedPlan = (
  uri: string,
  plan: Plan,
): Plan & { gherkin: FeatureGherkin } => {
  if (plan.parseErrors.length > 0 || !plan.gherkin) {
    throw pluginError(
      [
        `${uri} can't be parsed`,
        ...plan.parseErrors.map((error) => parseErrorText(uri, error)),
      ].join("\n"),
      { stack: "" },
    );
  }
  // A tag that can't be read (`./gherkinTags.ts`): the file's error, at the tag (its code frame too).
  const badTag = tagError(plan.gherkin.document);
  if (badTag) {
    throw thrownAt(
      pluginError(badTag.message, {
        at: [{ place: `${uri}:${String(badTag.line)}` }],
      }),
      badTag,
    );
  }
  return { ...plan, gherkin: plan.gherkin };
};

export const featureModule = ({
  runtime,
  cwd,
  file,
  uri,
  content,
  plan,
  options,
  supportFiles,
}: {
  /** The mode's feature runtime (`../../worker/node/feature.ts`, `../../worker/browser/feature.ts`). */
  runtime: string;
  /** The project's root. */
  cwd: string;
  /** The feature file's path (its map's source). */
  file: string;
  /** The feature file, from the root, with `/`. */
  uri: string;
  content: string;
  plan: Plan;
  options: RunOptions;
  /** The support files, absolute, in order. */
  supportFiles: readonly string[];
}) => {
  const { gherkin } = checkedPlan(uri, plan);
  const feature: Feature = { cwd, uri, gherkin, options };
  const code = treeCalls({
    content,
    tree: plan.tree,
    calls: {
      describe: ({ name }) => `describe(${stringify(name)}, () => {`,
      test: ({ name, tags, line }) =>
        `scenarioTest(${stringify(name)}, { tags: ${stringify(tags)} }, { line: ${String(line)} });`,
    },
  });
  code.prepend(
    [
      `import { feature } from ${stringify(runtime)};`,
      `const { describe, scenarioTest } = feature({ feature: ${stringify(feature)}, importSupport: ${importSupportCode(supportFiles)} });`,
    ].join(" ") + " ",
  );
  return {
    code: code.toString(),
    map: code.generateMap({ source: file, includeContent: true }),
  };
};
