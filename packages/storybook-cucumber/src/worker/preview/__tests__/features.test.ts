import { expect, test } from "vitest";
import { featuresIn, featuresOf, onFeaturesChange } from "../features.ts";

/** A map as the preset serves it in Storybook's preview (`core/preset/featuresModule.ts`). */
const features = {
  header: [
    {
      uri: "features/Session.feature",
      source: "Feature: Session\n",
      spans: [],
    },
    {
      uri: "src/Header.feature",
      source: "Feature: Header\n",
      spans: [],
    },
  ],
};

test("a stories file's features, by its meta's id", () => {
  expect(featuresIn(features, "header")).toEqual(features.header);
});

test("a stories file no feature runs on: none", () => {
  expect(featuresIn(features, "page")).toEqual([]);
});

test("a stories file's features: the same array at each ask (what React's `useSyncExternalStore` compares), none too", () => {
  expect(featuresIn(features, "header")).toBe(featuresIn(features, "header"));
  expect(featuresIn(features, "page")).toBe(featuresIn(features, "other"));
});

test("outside Storybook's preview (story tests: the placeholder's own map): none, and a subscription that's never told", () => {
  expect(featuresOf("header")).toEqual([]);
  let told = 0;
  const stop = onFeaturesChange(() => {
    told += 1;
  });
  stop();
  expect(told).toBe(0);
});
