// What Guides › Support code › Annotations says of `./extensions/cart.ts`, checked: not quoted.
import { After } from "@lotun/vitest-cucumber";
import { expect, TestRunner } from "vitest";

// Defined before the extension's hook (this file loads before `./support.ts`), so it runs after it:
// `After` hooks run in the reverse order of their definitions.
After(() => {
  expect(TestRunner.getCurrentTest()?.annotations).toEqual([
    expect.objectContaining({
      message: "the cart as it ended",
      type: "cart",
      attachment: expect.objectContaining({ contentType: "application/json" }),
    }),
  ]);
});
