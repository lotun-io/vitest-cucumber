import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import { featuresMapPlaceholder } from "../featuresModule.ts";
import { placeholderOf } from "../placeholder.ts";
import { previewSupportPlaceholder } from "../supportModule.ts";

test("a placeholder: its path as Vite writes it (any query), and the imports that may be it", () => {
  const placeholder = placeholderOf("featuresMap", "\0id");
  const file = ownModule("worker/preview/featuresMap");
  expect(placeholder.id).toBe("\0id");
  expect(placeholder.is(file.replaceAll("\\", "/"))).toBe(true);
  expect(placeholder.is(`${file}?v=1`)).toBe(true);
  expect(placeholder.is(ownModule("worker/preview/features"))).toBe(false);
  expect(placeholder.mayBe("./featuresMap.mjs")).toBe(true);
  expect(placeholder.mayBe("./featuresMap.ts")).toBe(true);
  expect(placeholder.mayBe("./featuresMap.ts?import")).toBe(true);
  expect(placeholder.mayBe("featuresMap")).toBe(true);
  expect(placeholder.mayBe("./features.ts")).toBe(false);
  expect(placeholder.mayBe("./myFeaturesMap.ts")).toBe(false);
});

test("the preview's two: the features map and the support module, each its own file and id", () => {
  expect(
    featuresMapPlaceholder.is(ownModule("worker/preview/featuresMap")),
  ).toBe(true);
  expect(
    previewSupportPlaceholder.is(ownModule("worker/preview/support")),
  ).toBe(true);
  expect(
    previewSupportPlaceholder.is(ownModule("worker/preview/featuresMap")),
  ).toBe(false);
  expect(previewSupportPlaceholder.mayBe("./support.mjs")).toBe(true);
  expect(featuresMapPlaceholder.mayBe("./support.mjs")).toBe(false);
  expect(featuresMapPlaceholder.id).not.toBe(previewSupportPlaceholder.id);
});
