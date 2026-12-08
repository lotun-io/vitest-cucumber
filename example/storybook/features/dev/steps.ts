// TEMPORARY (dev only, remove with `src/dev/`): `errors.feature`'s steps and hook, failing on purpose.
import { After, When } from "@lotun/vitest-cucumber";
import { expect } from "storybook/test";

When("a step fails", async () => {
  await expect(2).toBe(3);
});

When("a step throws an AggregateError", () => {
  throw new AggregateError([new Error("first"), new Error("second")], "two failed");
});

When("a step throws a string", () => {
  throw "boom";
});

After({ tags: "@dev-failing-after" }, () => {
  throw new Error("the After hook failed");
});
