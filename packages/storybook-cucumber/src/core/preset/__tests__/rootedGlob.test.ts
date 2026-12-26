import { expect, test } from "vitest";
import { rootedGlob } from "../rootedGlob.ts";

test("a glob from the root, absolute, the root escaped; a negated one's `!` in front", () => {
  expect(rootedGlob("/my (shop)", "features/**/*.ts")).toBe(
    "/my \\(shop\\)/features/**/*.ts",
  );
  expect(rootedGlob("/shop", "!features/old/**")).toBe(
    "!/shop/features/old/**",
  );
  expect(rootedGlob("/shop", "!(a|b)/*.ts")).toBe("/shop/!(a|b)/*.ts");
});

test("an absolute glob as it is, a negated one too", () => {
  for (const glob of ["/steps/**/*.ts", "!/steps/old/**"]) {
    expect(rootedGlob("/shop", glob)).toBe(glob);
  }
});
