// A feature file as the addon plans it: the plugin's plan (`plans.planOf`, cached by its text), its
// text and its path from the root, checked (`checkedPlan`: it parses, its tags can be read), or
// what stops it (`FailedPlan`: the plugin's error; any other under the plugin's sentence, its
// cause). Its text is the caller's (story tests: Vite's, as the plugin's transform gets it), else
// read from disk (another feature's label, Storybook's indexer). Main only.
import {
  checkedPlan,
  type FeatureGherkin,
  type FeaturePlans,
  type FeatureSuite,
  isPluginError,
} from "@lotun/vitest-cucumber/internal/core";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { slash } from "../../utils/slash.ts";
import { addonError } from "../utils/errors.ts";
import { fileErrorReason } from "../utils/fileErrorReason.ts";

/** A feature file planned: its text, its test tree, its Gherkin. */
export interface FeaturePlan {
  /** The feature file, from the root, with `/`. */
  uri: string;
  /** Its text, as it was planned. */
  content: string;
  tree: FeatureSuite;
  gherkin: FeatureGherkin;
}

/** What stops a feature file from having a plan. */
export interface FailedPlan {
  error: Error;
}

/**
 * A failed plan for `error`: the plugin's own as it is; any other (Node's, Storybook's, the
 * project's) under the plugin's `header`, the error its cause.
 */
export const failedPlan = (
  error: unknown,
  header = "feature file can't be planned",
): FailedPlan => ({
  error: isPluginError(error) ? error : addonError(header, { cause: error }),
});

/** Feature files' plans on the plugin's `plans`, for the project at `root`. */
export const featurePlansOn =
  (plans: Pick<FeaturePlans, "planOf">, root: () => string) =>
  /** Feature file `file`'s plan, from its text `content` (read from disk if not given): thrown if it fails. */
  async (file: string, content?: string): Promise<FeaturePlan> => {
    const uri = slash(path.relative(root(), file));
    const text =
      content ??
      (await readFile(file, "utf8").catch((error: unknown) => {
        throw addonError(`${uri} can't be read (${fileErrorReason(error)})`, {
          stack: "",
        });
      }));
    const { tree, gherkin } = checkedPlan(uri, file, plans.planOf(file, text));
    return { uri, content: text, tree, gherkin };
  };
