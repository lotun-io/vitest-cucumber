import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, test } from "vitest";
import { storybookStepsOfFiles } from "../supportSteps.ts";

const root = mkdtempSync(path.join(tmpdir(), "support-steps-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

test("a support file's places: its path in full, the definition's line and column (a host of any root shows them from its own)", async () => {
  const file = path.join(root, "app/steps/stories.ts");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    file,
    `\n  Given("the {storybook:story} story with {color}", () => {});\n`,
  );
  const { errors } = await storybookStepsOfFiles([file]);
  expect(errors).toEqual([
    expect.objectContaining({ at: { file, line: 2, column: 3 } }),
  ]);
});

test("a support file that can't be read: the addon's error at the file, Node's its cause", async () => {
  await expect(
    storybookStepsOfFiles([path.join(root, "app/steps/gone.ts")]),
  ).rejects.toMatchObject({
    message: "[@lotun/storybook-cucumber] the support file can't be read",
    cause: { code: "ENOENT", stack: "" },
    stacks: [
      {
        method: "",
        file: path.join(root, "app/steps/gone.ts"),
        line: 1,
        column: 1,
      },
    ],
  });
});
