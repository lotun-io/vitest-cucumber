import { When } from "@lotun/vitest-cucumber";

When("I pay", async (world) => {
  const { canvas, userEvent } = world.story;
  await userEvent.click(canvas.getByRole("button", { name: "Pay" }));
});
