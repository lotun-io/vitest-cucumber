// A run's limits (the runtime's `Timeouts`), of Vitest's config and the project's `.timeouts()`
// (`defineSupport`'s builder): a project's default where it gave one, else Vitest's `hookTimeout`
// for every hook, maker and transformer, and the scenario's test timeout, shared by what has no
// limit of its own. A scenario's test timeout is found as Vitest 5.1.2 finds a test's
// (`createSuiteCollector`): of its tags' definitions with a `timeout`, the one of highest priority
// (the lowest number), the last of equal ones, else `testTimeout`; one a tag gave stands in for the
// project's `step` too. Vitest's config is its runner's (`./vitestRunner.ts`), read as each feature
// file starts (a setup file's `vi.setConfig()` in it, a test's not, as for Vitest's own). And the
// limit of a definition whose `timeout` is a tag's name. Vitest's hosts only.
import { RuntimeError, type Timeouts } from "@lotun/cucumber-runtime";
import type { DefaultTimeouts } from "../../types/api.ts";
import type { PluginConventions } from "../platform/conventions.ts";
import { vitestRunner, type VitestTag } from "./vitestRunner.ts";

/** Vitest's settings the limits are made of, as the feature file running found them. */
let config: { hookTimeout: number; testTimeout: number; tags: VitestTag[] };

/** Reads Vitest's config for the feature file that starts. */
export const readVitestConfig = () => {
  const { hookTimeout, testTimeout, tags = [] } = vitestRunner().config;
  config = { hookTimeout, testTimeout, tags };
};

/** Vitest's `hookTimeout`, for the feature file running. */
export const hookTimeout = () => config.hookTimeout;

/**
 * A limit as the runtime takes it: `0` (and `Infinity`, `null` in a page: its config crosses as
 * JSON) none of its own, `-1`.
 */
const limitOf = (timeout: number | null) =>
  timeout !== null && timeout > 0 && Number.isFinite(timeout) ? timeout : -1;

/** The timeout `tags` give a test, if one does (Vitest's own rule). */
export const tagsTimeout = (
  tags: readonly string[],
  definitions: readonly VitestTag[],
) =>
  tags
    .flatMap((tag) => definitions.find(({ name }) => name === tag) ?? [])
    .filter(({ timeout }) => timeout !== undefined)
    .sort((a, b) => (b.priority ?? Infinity) - (a.priority ?? Infinity) || 0)
    .at(-1)?.timeout;

/** A BeforeAll or AfterAll run's limits (the context's maker's too). */
export const globalTimeouts = (defaults: DefaultTimeouts): Timeouts => ({
  globalHook: limitOf(defaults.globalHook ?? config.hookTimeout),
});

/** The limits of a scenario whose test has `tags` (a context it makes too: the first run does). */
export const scenarioTimeouts = (
  defaults: DefaultTimeouts,
  tags: readonly string[],
): Timeouts => {
  const ofTags = tagsTimeout(tags, config.tags);
  const shared = limitOf(ofTags ?? config.testTimeout);
  return {
    ...globalTimeouts(defaults),
    hook: limitOf(defaults.hook ?? config.hookTimeout),
    step: limitOf(ofTags === undefined ? (defaults.step ?? 0) : 0),
    ...(shared > 0 && { scenario: shared }),
  };
};

/** The timeout of the Vitest tag `name`; none, the call's error (the runtime puts it there). */
const tagTimeout = (name: string) => {
  const tag = config.tags.find((definition) => definition.name === name);
  if (!tag) {
    throw new RuntimeError(
      `the timeout "${name}" isn't a tag of the project's, add it to Vitest's tags option with its timeout`,
      { kind: "user" },
    );
  }
  if (tag.timeout === undefined) {
    throw new RuntimeError(
      `the timeout "${name}" is a tag without a timeout, give it one in Vitest's tags option`,
      { kind: "user" },
    );
  }
  return tag.timeout;
};

/** `conventions`, the plugin's own reading a `timeout` that's a Vitest tag's name. */
export const withTagTimeouts = (
  conventions: PluginConventions,
): PluginConventions => ({
  ...conventions,
  "@lotun/vitest-cucumber": {
    ...conventions["@lotun/vitest-cucumber"],
    timeoutOf: (timeout) =>
      limitOf(typeof timeout === "string" ? tagTimeout(timeout) : timeout),
  },
});
