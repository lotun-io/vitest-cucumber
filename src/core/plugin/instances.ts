// One plugin instance runs a project. A project can have more: a root `cucumber()` inherited
// (`extends: true`, as Storybook writes its project) next to an extension's own (Storybook's story
// tests, its addon's preset's), or `cucumber()` written twice. The extension's runs it, a plain one
// steps aside (its hooks doing nothing from `configResolved` on: `./createPlugin.ts`); two of one
// kind are an error. Each instance marks itself in Vite's `api` field under a registered symbol
// (`Symbol.for`): the same in every copy of the plugin (the config file's, the addon's preset's,
// loaded by Storybook's own loader).
import { pluginError } from "../../utils/errors.ts";

/** What an instance tells the others in its project. */
export interface InstanceMark {
  /** Who added it, for the error: `cucumber()`, or the extension's package. */
  owner: string;
  extended: boolean;
}

/** The mark's key, the same in every copy of the plugin. */
const key = Symbol.for("@lotun/vitest-cucumber:instance");

/** A plugin's `api` with `mark`. */
export const markedApi = (mark: InstanceMark) => ({ [key]: mark });

const markOf = ({ api }: { api?: unknown }): InstanceMark | undefined =>
  typeof api === "object" && api !== null && key in api
    ? (api as { [key]: InstanceMark })[key]
    : undefined;

/** Whether `plugin` is an instance of the plugin (`cucumber()`'s or an extension's), any copy. */
export const isInstance = (plugin: { api?: unknown }) =>
  markOf(plugin) !== undefined;

/**
 * Whether the instance marked `self` runs the project of the resolved `plugins`; two instances of
 * one kind there throw.
 */
export const runsProject = (
  self: InstanceMark,
  plugins: readonly { api?: unknown }[],
): boolean => {
  const marks = plugins.flatMap((plugin) => markOf(plugin) ?? []);
  const extended = marks.filter((mark) => mark.extended);
  const plain = marks.filter((mark) => !mark.extended);
  for (const same of [extended, plain]) {
    if (same.length > 1) {
      throw pluginError(
        `the plugin is added ${same.length} times to this project (${same.map((mark) => mark.owner).join(", ")}): keep one`,
        { stack: "" },
      );
    }
  }
  return self.extended || extended.length === 0;
};
