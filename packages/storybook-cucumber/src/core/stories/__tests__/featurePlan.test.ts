import { expect, test } from "vitest";
import { featurePlansOn } from "../featurePlan.ts";

test("a feature file that can't be read: the addon's error, Node's its cause", async () => {
  const planOf = featurePlansOn({
    uriOf: () => "features/gone.feature",
    checkedPlanOf: () => {
      throw new Error("no text to plan");
    },
  });
  await expect(planOf("/no/such/gone.feature")).rejects.toMatchObject({
    message: "[@lotun/storybook-cucumber] features/gone.feature can't be read",
    cause: { code: "ENOENT", stack: "" },
  });
});
