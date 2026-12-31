// One plugin instance runs a project. A project can have more, Vite joining a config's plugins with a
// project's (`extends: true`), those of one name too: a root `cucumber()` inherited next to the
// project's own, or next to an extension's (Storybook's story tests, its preview: its addon's
// preset's). The extension's runs it, else the last one, the project's own coming after what it
// inherits; the others step aside (their hooks doing nothing from `configResolved` on:
// `./createPlugin.ts`), their options not applied. Each instance marks itself in Vite's `api` field
// under a registered symbol (`../../utils/names.ts`): the same in every copy of the plugin (the
// config file's, the addon's preset's, loaded by Storybook's own loader). Main only.
import { instanceKey } from "../../utils/names.ts";

/** What an instance tells the others in its project: whether it's an extension's. */
export interface InstanceMark {
  extended: boolean;
}

/** A plugin's `api` with `mark`. */
export const markedApi = (mark: InstanceMark) => ({ [instanceKey]: mark });

const markOf = ({ api }: { api?: unknown }): InstanceMark | undefined =>
  typeof api === "object" && api !== null && instanceKey in api
    ? (api as { [instanceKey]: InstanceMark })[instanceKey]
    : undefined;

/** Whether `plugin` is an instance of the plugin (`cucumber()`'s or an extension's), any copy. */
export const isInstance = (plugin: { api?: unknown }) =>
  markOf(plugin) !== undefined;

/** Whether `plugin` is an instance of `cucumber()`'s, any copy, not an extension's. */
export const isPlainInstance = (plugin: { api?: unknown }) =>
  markOf(plugin)?.extended === false;

/** Whether the instance marked `self` runs the project of the resolved `plugins`. */
export const runsProject = (
  self: InstanceMark,
  plugins: readonly { api?: unknown }[],
): boolean => {
  const marks = plugins.flatMap((plugin) => markOf(plugin) ?? []);
  return self === (marks.find((mark) => mark.extended) ?? marks.at(-1));
};
