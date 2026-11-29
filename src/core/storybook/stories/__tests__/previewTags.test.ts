import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, test } from "vitest";
import { slash } from "../../../../utils/slash.ts";
import { previewTagsOf } from "../previewTags.ts";

const root = mkdtempSync(path.join(tmpdir(), "preview-tags-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** A Storybook config folder `name`, its preview `preview` (a file name and its text), if any. */
const configDir = (name: string, preview?: [string, string]) => {
  const dir = path.join(root, name);
  mkdirSync(dir, { recursive: true });
  if (preview) {
    writeFileSync(path.join(dir, preview[0]), preview[1]);
  }
  return dir;
};

test("a preview's tags, read without running it as the addon reads them: its default export's `tags`, or its `tags` export", async () => {
  const plain = configDir("plain", [
    "preview.tsx",
    'import type { Preview } from "@storybook/react-vite";\nconst preview: Preview = { tags: ["visual", "!dev"], parameters: {} };\nexport default preview;\n',
  ]);
  expect(await previewTagsOf(plain).read()).toEqual(["visual", "!dev"]);
  const named = configDir("named", [
    "preview.ts",
    'export const tags = ["autodocs"];\n',
  ]);
  expect(await previewTagsOf(named).read()).toEqual(["autodocs"]);
});

test("a preview without tags, or no preview: none", async () => {
  const untagged = configDir("untagged", [
    "preview.ts",
    "export default { parameters: {} };\n",
  ]);
  expect(await previewTagsOf(untagged).read()).toEqual([]);
  expect(await previewTagsOf(configDir("none")).read()).toEqual([]);
});

test("which file's event may change them: the folder's `preview.<ext>`, nothing else", () => {
  const dir = configDir("events");
  const { isPreview } = previewTagsOf(dir);
  const at = (name: string) => slash(path.join(dir, name));
  expect(isPreview(at("preview.ts"))).toBe(true);
  expect(isPreview(at("preview.tsx"))).toBe(true);
  expect(isPreview(at("main.ts"))).toBe(false);
  expect(isPreview(at("previews.ts"))).toBe(false);
  expect(isPreview(at("preview/index.ts"))).toBe(false);
});
