import path from "node:path";
import { expect, test } from "vitest";
import { importPathOf } from "../devWatch.ts";

test("a feature's import path is Storybook's: from its working folder, `./` before it but a `..` one's", () => {
  const workingDir = path.resolve("/project");
  expect(
    importPathOf(path.join(workingDir, "features/cart.feature"), workingDir),
  ).toBe("./features/cart.feature");
  expect(
    importPathOf(path.resolve("/shared/features/cart.feature"), workingDir),
  ).toBe("../shared/features/cart.feature");
  // A folder named `..x` is the working folder's own.
  expect(
    importPathOf(path.join(workingDir, "..x/cart.feature"), workingDir),
  ).toBe("./..x/cart.feature");
});
