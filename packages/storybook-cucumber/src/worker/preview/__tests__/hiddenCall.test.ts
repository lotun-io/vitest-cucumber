// A hook's code as a call of Storybook's instrumenter (`../hiddenCall.ts`): awaited, its failure the
// runtime's to keep.
import { expect, test } from "vitest";
import { hiddenCall } from "../hiddenCall.ts";

test("the code is run once and waited for; its failure isn't the call's", async () => {
  const ran: string[] = [];
  await hiddenCall(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    ran.push("hook");
  });
  expect(ran).toEqual(["hook"]);
  await expect(
    hiddenCall(() => Promise.reject(new Error("the hook's own"))),
  ).resolves.toBeUndefined();
});
