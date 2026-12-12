import { expect, test } from "vitest";
import { stackLocate } from "../stackLocate.ts";

const locate = stackLocate("/storybook/");

test("a V8 stack: its first frame, the script's path from the base, its query dropped", async () => {
  expect(
    await locate([
      [
        "Error",
        "    at Given (http://localhost:6006/storybook/assets/steps-B1x.js?v=2:3:5)",
        "    at http://localhost:6006/storybook/assets/support-C2y.js:9:1",
      ].join("\n"),
    ]),
  ).toEqual([{ uri: "assets/steps-B1x.js", line: 3, column: 5 }]);
});

test("a Firefox or Safari stack: its first frame the same way", async () => {
  expect(
    await locate([
      [
        "Given@http://localhost:6006/storybook/assets/steps-B1x.js:3:5",
        "@http://localhost:6006/storybook/assets/support-C2y.js:9:1",
      ].join("\n"),
    ]),
  ).toEqual([{ uri: "assets/steps-B1x.js", line: 3, column: 5 }]);
});

test("a script outside the base: its path as it is", async () => {
  expect(
    await locate(["Error\n    at http://localhost:6006/other/steps.js:3:5"]),
  ).toEqual([{ uri: "/other/steps.js", line: 3, column: 5 }]);
});

test("each stack in its order, one without a frame nowhere", async () => {
  expect(
    await locate([
      "Error\n    at http://localhost:6006/storybook/a.js:1:2",
      "Error: no frames",
      "",
      "Error\n    at http://localhost:6006/storybook/b.js:3:4",
    ]),
  ).toEqual([
    { uri: "a.js", line: 1, column: 2 },
    undefined,
    undefined,
    { uri: "b.js", line: 3, column: 4 },
  ]);
});
