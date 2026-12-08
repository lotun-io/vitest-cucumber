// Storybook: the tags a project's preview gives every story (`.storybook/preview`'s `tags`), read
// as the Vitest addon reads them, without running the preview (its `getTagsFromPreview`, read
// 2026-12-05, 11.0.2: `getInterpretedFile` of `<configDir>/preview`, then `readConfig`'s
// `getValue(["tags"])` if `inspect(["tags"])` reads a value; the addon refuses any but strings): the first of a story's tags its test has (`./storybookTags.ts`). A
// preview that isn't there has none; one that can't be read throws (the plans' error, as the
// addon's would stop its Vitest).
import path from "node:path";
import { getInterpretedFile } from "storybook/internal/common";
import { readConfig } from "storybook/internal/csf-tools";
import { slash } from "../../utils/slash.ts";

/** A project's preview: its file (if there is one, with `/`), and its tags. */
export interface PreviewTags {
  /** Whether `file` (with `/`) may be the preview: its event may change the tags. */
  isPreview: (file: string) => boolean;
  /** The preview's tags, read from its file. */
  read: () => Promise<string[]>;
}

/** The preview of the Storybook config folder `configDir`. */
export const previewTagsOf = (configDir: string): PreviewTags => {
  const base = slash(path.join(path.resolve(configDir), "preview"));
  return {
    // `preview.ts`, `preview.tsx`, … (`getInterpretedFile`'s extensions), whichever it is now.
    isPreview: (file) =>
      file.startsWith(`${base}.`) && !file.slice(base.length + 1).includes("/"),
    read: async () => {
      const file = getInterpretedFile(base);
      if (file === undefined) {
        return [];
      }
      const config = await readConfig(file);
      const tags: unknown =
        config.inspect(["tags"]).kind === "value"
          ? config.getValue(["tags"])
          : [];
      return Array.isArray(tags)
        ? tags.filter((tag): tag is string => typeof tag === "string")
        : [];
    },
  };
};
