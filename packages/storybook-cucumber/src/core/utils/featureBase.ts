// A feature file's name without its extension (the plugin's `featureFilePattern`: `.feature`,
// `.feature.md`). Main only.
import { featureFilePattern } from "@lotun/vitest-cucumber/internal/core";

/** `file` without its feature file extension (`cart.feature` → `cart`). */
export const featureBase = (file: string) =>
  file.replace(featureFilePattern, "");
