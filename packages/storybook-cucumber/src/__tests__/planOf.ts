// The unit tests' feature plans: the plugin's (`createFeaturePlans`), at the file system's root, so
// a feature file's `uri` is its path from there. Main only.
import {
  configurationOf,
  createFeaturePlans,
} from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";

const root = path.resolve("/");
const plans = createFeaturePlans({
  root: () => root,
  configuration: configurationOf({ import: ["support"] }),
});

/** Feature file `uri`'s plan (its text `content`): its test tree, its parse errors, its Gherkin. */
export const planOf = (content: string, uri: string) =>
  plans.planOf(path.join(root, uri), content);
