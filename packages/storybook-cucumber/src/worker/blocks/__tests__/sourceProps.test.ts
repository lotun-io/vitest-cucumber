import { expect, test } from "vitest";
import type { FeatureSource } from "../../../utils/featureSource.ts";
import { gherkinLanguage } from "../gherkin.ts";
import { sourcePropsOf } from "../sourceProps.ts";

const feature: FeatureSource = {
  uri: "features/cart.feature",
  source: "Feature: Cart\n",
  spans: [],
};

test("a feature's `Source` props: its text, the addon's Gherkin language, unformatted", () => {
  expect(sourcePropsOf(feature)).toEqual({
    code: "Feature: Cart\n",
    language: gherkinLanguage,
    format: false,
  });
});
