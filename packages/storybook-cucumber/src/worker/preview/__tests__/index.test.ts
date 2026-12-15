import { expect, test } from "vitest";
import cucumberDefault, { beforeAll, cucumber } from "../index.ts";

test("without the support code served (story tests): `beforeAll` does nothing", async () => {
  await expect(beforeAll()).resolves.toBeUndefined();
});

test("`cucumber()`, also the default export: the annotations for `definePreview`'s `addons`", () => {
  expect(cucumber()).toEqual({ beforeAll });
  expect(cucumberDefault).toBe(cucumber);
});
