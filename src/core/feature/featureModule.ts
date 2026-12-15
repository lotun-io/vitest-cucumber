// A feature file's test module. Its feature's line (the `Feature:` keyword's), before the feature's
// own call, imports its mode's feature runtime and gives it the feature (its Gherkin, as plain data)
// and a function importing the support files; the runtime gives back the calls
// (`../../worker/vitest/feature.ts`). Every line of the file is a line of the module: a suite's
// `describe`, a scenario's `scenarioTest`, else empty (`./treeCalls.ts`), so each call is on its
// Gherkin line, the runtime's too (the frame of the file's `beforeAll` and `afterAll`). A feature file that doesn't parse
// (a list, every parse error a member at its place), or has a tag that can't be read
// (`./gherkinTags.ts`, at the tag): its error thrown, the plugin's, which its caller makes the
// module that fails with it (`./failingModule.ts`).
import type { ParseError } from "@cucumber/messages";
import type {
  Feature,
  FeatureGherkin,
  RunOptions,
} from "../../types/feature.ts";
import { placeError, pluginError, pluginErrors } from "../../utils/errors.ts";
import { importSupportCode } from "../support/importSupportCode.ts";
import { stringify } from "../utils/stringify.ts";
import { tagError } from "./gherkinTags.ts";
import type { Plan } from "./plan.ts";
import { treeCalls } from "./treeCalls.ts";

/**
 * A parse error of feature file `file` as a member of its list: Gherkin's message without its
 * `(line:column): ` (when it's the error's own place), at its place (none without one).
 */
const parseErrorOf = (file: string, { message, source }: ParseError) => {
  const { line, column } = source.location ?? {};
  if (line === undefined) {
    return placeError({ what: message, stack: "" });
  }
  const own = `(${column === undefined ? `${line}` : `${line}:${column}`}): `;
  return placeError({
    what: message.startsWith(own) ? message.slice(own.length) : message,
    position: { file, line, column: column ?? 1 },
  });
};

/**
 * `plan` (feature file `file`'s, `uri` from the root), if its test module can be made: thrown, the
 * plugin's error, if the file doesn't parse (a list, every parse error at its place) or has a tag
 * that can't be read (at the tag).
 */
export const checkedPlan = (
  uri: string,
  file: string,
  plan: Plan,
): Plan & { gherkin: FeatureGherkin } => {
  if (plan.parseErrors.length > 0 || !plan.gherkin) {
    throw pluginErrors(
      `${uri} can't be parsed`,
      plan.parseErrors.map((error) => parseErrorOf(file, error)),
    );
  }
  // A tag that can't be read (`./gherkinTags.ts`): the file's error, at the tag (its code frame too).
  const badTag = tagError(plan.gherkin.document);
  if (badTag) {
    throw pluginError(badTag.message, {
      position: { file, line: badTag.line, column: badTag.column },
    });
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
  const { gherkin } = checkedPlan(uri, file, plan);
  const feature: Feature = { cwd, uri, gherkin, options };
  const code = treeCalls({
    content,
    tree: plan.tree,
    prelude: [
      `import { feature } from ${stringify(runtime)};`,
      `const { describe, scenarioTest } = feature({ feature: ${stringify(feature)}, importSupport: ${importSupportCode(supportFiles)} });`,
    ].join(" "),
    calls: {
      describe: ({ name }) => `describe(${stringify(name)}, () => {`,
      test: ({ name, tags, line }) =>
        `scenarioTest(${stringify(name)}, { tags: ${stringify(tags)} }, { line: ${String(line)} });`,
    },
  });
  return {
    code: code.toString(),
    map: code.generateMap({ source: file, includeContent: true }),
  };
};
