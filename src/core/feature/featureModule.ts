// A feature file's test module. Its first line, before its own call, imports the worker's feature
// runtime and gives it the feature (its Gherkin, as plain data) and a function importing the
// support files; the runtime gives back the calls (node mode's: `../../worker/node/feature.ts`). Every other
// line of the file is a line of the module: a suite's `describe`, a scenario's `scenarioTest`, else
// empty (`./treeCalls.ts`), so each call is on its Gherkin line. A feature file that doesn't parse
// (every parse error at its place), or has a tag that can't be read (`./gherkinTags.ts`, thrown at
// the tag): its error thrown, the plugin's, which its caller makes the module that fails with it
// (`../utils/failingModule.ts`).
import type { ParseError } from "@cucumber/messages";
import type { Feature, RunOptions } from "../../types/feature.ts";
import { pluginError } from "../../utils/errors.ts";
import { importSupportCode } from "../support/importSupportCode.ts";
import { thrownAt } from "../utils/failingModule.ts";
import { ownModule } from "../utils/ownModule.ts";
import { stringify } from "../utils/stringify.ts";
import { tagError } from "./gherkinTags.ts";
import type { Plan } from "./plan.ts";
import { treeCalls } from "./treeCalls.ts";

/** The feature runtime (node mode's: `../../worker/node/feature.ts`). */
const runtime = ownModule("worker/node/feature");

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

export const featureModule = ({
  cwd,
  file,
  uri,
  content,
  plan,
  options,
  supportFiles,
}: {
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
  const feature: Feature = { cwd, uri, gherkin: plan.gherkin, options };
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
