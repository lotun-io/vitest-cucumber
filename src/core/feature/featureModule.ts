// A feature file's test module. Its feature's line (the `Feature:` keyword's), before the feature's
// own call, imports its mode's feature runtime and gives it the feature (its Gherkin, as plain data)
// and a function importing the support files; the runtime gives back the calls
// (`../../worker/vitest/feature.ts`). Every line of the file is a line of the module: a suite's
// `describe`, a scenario's `scenarioTest`, else empty (`./treeCalls.ts`), so each call is on its
// Gherkin line, the runtime's too (the frame of the file's `beforeAll` and `afterAll`). Made of a
// checked plan (`./checkedPlan.ts`: the caller's, which makes a feature that can't be planned the
// module that fails with its error, `./failingModule.ts`). Main only.
import type { Feature, RunOptions } from "../../types/feature.ts";
import { importSupportCode } from "../support/importSupportCode.ts";
import { parsedJson, stringify } from "../utils/stringify.ts";
import type { CheckedPlan } from "./checkedPlan.ts";
import { treeCalls } from "./treeCalls.ts";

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
  plan: CheckedPlan;
  options: RunOptions;
  /** The support files, absolute, in order. */
  supportFiles: readonly string[];
}) => {
  const { gherkin } = plan;
  const feature: Feature = { cwd, uri, gherkin, options };
  const code = treeCalls({
    content,
    tree: plan.tree,
    prelude: [
      `import { feature } from ${stringify(runtime)};`,
      `const { describe, scenarioTest } = feature({ feature: ${parsedJson(feature)}, importSupport: ${importSupportCode(supportFiles)} });`,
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
