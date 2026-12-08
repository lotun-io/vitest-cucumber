// The addon's errors in main: the plugin's kind (`pluginError`, its places' layout), the addon's name
// their prefix (`addonError`); about places in the user's files: one (`locatedError`), or a list of
// them under a sentence (`locatedErrors`: a feature that can't be linked to its stories, every
// reason listed). Main only.
import { pluginError } from "@lotun/vitest-cucumber/internal/core";
import { packageName } from "../../utils/packageName.ts";

/** The addon's error: the plugin's (`pluginError`), the addon's name its prefix. */
export const addonError = (
  message: string,
  options: Omit<NonNullable<Parameters<typeof pluginError>[1]>, "owner"> = {},
) => pluginError(message, { ...options, owner: packageName });

/**
 * What a located error says: its sentence (what's wrong, then what to do), and each place in the
 * user's files it refers to (`path:line[:column]` from the project's root), in a stack's order:
 * what it points to first, the line it comes from last.
 */
export interface Located {
  message: string;
  at: readonly string[];
}

/** The addon's error about places in the user's files: its message, each place on a line of its own. */
export const locatedError = (message: string, at: readonly string[]) =>
  addonError(message, { at: at.map((place) => ({ place })) });

/**
 * The addon's error for several located errors (`items`) under `header`: each as `- ` and its
 * message, its places under it; one written twice, listed once.
 */
export const locatedErrors = (header: string, items: readonly Located[]) =>
  addonError(
    [
      header,
      ...new Set(
        items.map(({ message, at }) =>
          [`- ${message}`, ...at.map((place) => `  ${place}`)].join("\n"),
        ),
      ),
    ].join("\n"),
    { stack: "" },
  );
