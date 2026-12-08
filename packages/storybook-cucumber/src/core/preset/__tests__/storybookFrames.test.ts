import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, test } from "vitest";
import { storybookFrames } from "../storybookFrames.ts";

const require = createRequire(import.meta.url);

/** `@storybook/addon-vitest`'s Vitest plugin as installed (no export reaches it: read as text). */
const pluginText = readFileSync(
  path.join(
    path.dirname(require.resolve("@storybook/addon-vitest/package.json")),
    "dist/vitest-plugin/index.js",
  ),
  "utf8",
);

test("Storybook's frames: a copy of addon-vitest's `INTERNAL_FRAME_PATTERNS`, which its `onStackTrace` leaves out before the project's own is asked", () => {
  const list = /\bINTERNAL_FRAME_PATTERNS = \[\n([\s\S]*?)\n\];/.exec(
    pluginText,
  )?.[1];
  expect(
    list,
    "addon-vitest's `INTERNAL_FRAME_PATTERNS` not found: its plugin is written another way",
  ).toBeDefined();
  expect(
    String(list)
      .split("\n")
      .map((line) => line.trim().replace(/,$/, "")),
  ).toEqual(storybookFrames.map(String));
  expect(pluginText).toContain(
    "onStackTrace: (error, frame) => isStorybookInternalFrame(frame.file) ? !1 : nonMutableInputConfig.test?.onStackTrace?.(error, frame) ?? !0,",
  );
});
