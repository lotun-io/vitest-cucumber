// The docs block: the props addon-docs' `Source` draws a feature with (`./features.tsx`): its text,
// the addon's Gherkin language (`./gherkin.ts`), unformatted; the project's own children get them
// too. Storybook's preview only.
import type { SourceProps } from "@storybook/addon-docs/blocks";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { gherkinLanguage } from "./gherkin.ts";

/** Storybook's `Source` props for `feature`: its text, the addon's Gherkin language, unformatted. */
export const sourcePropsOf = (feature: FeatureSource): SourceProps =>
  // The language is registered (`./highlighter.ts`): `Source`'s type lists Storybook's own only.
  ({
    code: feature.source,
    language: gherkinLanguage as SourceProps["language"],
    format: false,
  });
