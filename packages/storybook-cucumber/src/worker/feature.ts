// What a feature's stories module takes of its stories file (`../core/stories/featureStories.ts`
// writes the calls), CSF 3 and CSF factories alike: the story a scenario runs on (`storyOf`), its
// meta (`metaOf`). Browser-safe.

/** A CSF factory's object (`preview.meta(…)`, `meta.story(…)`), by its tag. */
const tagged = <Tag extends string>(
  value: unknown,
  tag: Tag,
): value is { _tag: Tag; input: Record<string, unknown>; meta?: unknown } =>
  typeof value === "object" &&
  value !== null &&
  "_tag" in value &&
  value._tag === tag &&
  "input" in value &&
  typeof value.input === "object" &&
  value.input !== null;

/**
 * A stories file's story as a scenario's story's base: a function story's function its `render`;
 * a factory story (CSF 4: `meta.story(…)`, `Story.extend(…)`), its input (the annotations it was
 * made with, an extended one's merged already, a function's its `render`).
 */
export const storyOf = (story: unknown): object => {
  if (tagged(story, "Story")) {
    return story.input;
  }
  if (typeof story === "function") {
    return { ...story, render: story };
  }
  return typeof story === "object" && story !== null ? story : {};
};

/**
 * A stories file's own meta, from its module: its default export (CSF 3; or a factory meta
 * exported as one, its input), else its first factory story's meta's input (CSF 4 exports no meta:
 * Storybook's preview takes it there too, `processCSFFile`).
 */
const ownMetaOf = (stories: unknown): unknown => {
  if (typeof stories !== "object" || stories === null) {
    return undefined;
  }
  const { default: exported, ...named } = stories as Record<string, unknown>;
  if (exported !== undefined) {
    return tagged(exported, "Meta") ? exported.input : exported;
  }
  const story = Object.values(named).find((value) => tagged(value, "Story"));
  return story && tagged(story.meta, "Meta") ? story.meta.input : undefined;
};

/**
 * A stories file's meta (its module's: `ownMetaOf`) as a feature's stories module's: without the
 * stories it selects (`includeStories`, `excludeStories`: they'd select the module's), its `play`
 * (a scenario plays only its steps) or its `id` (the module writes the feature's own: its stories'
 * ids, whatever their titles, `../core/stories/featureStories.ts`).
 */
export const metaOf = (stories: unknown): object => {
  const meta = ownMetaOf(stories);
  if (typeof meta !== "object" || meta === null) {
    return {};
  }
  const {
    includeStories: _include,
    excludeStories: _exclude,
    play: _play,
    id: _id,
    ...rest
  } = meta as Record<string, unknown>;
  return rest;
};
