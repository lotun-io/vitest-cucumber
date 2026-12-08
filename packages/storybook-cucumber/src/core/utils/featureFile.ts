// A feature file, by its name: Gherkin (`.feature`) or Gherkin in Markdown (`.feature.md`), the
// plugin's. Main only.

const featureExtension = /\.feature(\.md)?$/;

/** Whether `file` is a feature file. */
export const isFeatureFile = (file: string) => featureExtension.test(file);

/** `file` without its feature file extension (`cart.feature` → `cart`). */
export const featureBase = (file: string) => file.replace(featureExtension, "");
