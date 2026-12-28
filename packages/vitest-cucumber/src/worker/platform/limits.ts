// A run's limits (the runtime's `Timeouts`), of Vitest's settings and the project's `.timeouts()`
// (`defineSupport`'s builder): a project's default where it gave one, else Vitest's `hookTimeout`
// for every hook, maker and transformer, and the scenario's test timeout, shared by what has no
// limit of its own. A scenario's test timeout is found as Vitest 5.1.2 finds a test's
// (`createSuiteCollector`): of its tags' definitions with a `timeout`, the one of highest priority
// (the lowest number), the last of equal ones, else `testTimeout`; one a tag gave stands in for the
// project's `step` too. A `timeout` that's a tag's name, a definition's or a project's default, is
// that tag's `timeout`; with none, as if it weren't written. Where the settings come from is the
// host's (Vitest's hosts: `../vitest/limits.ts`). Vitest-free (ESLint's rule for `platform/`).
import type { Timeouts } from "@lotun/cucumber-runtime";
import type { DefaultTimeouts } from "../../types/api.ts";
import type { PluginConventions } from "./conventions.ts";

/** A Vitest tag as its config has it, what a timeout needs of it. */
export interface VitestTag {
  name: string;
  timeout?: number | undefined;
  priority?: number | undefined;
}

/** Vitest's settings the limits are made of. */
export interface VitestTimeouts {
  hookTimeout: number;
  testTimeout: number;
  tags: readonly VitestTag[];
}

/**
 * A limit as the runtime takes it: `Infinity`, and `null` (what a page has of it: its config crosses as
 * JSON), are none of its own, `0`.
 */
const limitOf = (timeout: number | null) =>
  timeout !== null && timeout > 0 && Number.isFinite(timeout) ? timeout : 0;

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

/** The limits of a host's runs, of Vitest's `settings`, asked each time (they may change by file). */
export const createLimits = (settings: () => VitestTimeouts) => {
  /**
   * The limit a `timeout` written in the support code sets: a number, or a Vitest tag's name, its
   * `timeout`; a name that's no tag, or a tag without one, none, as if it weren't written.
   */
  const limitWritten = (timeout: number | string | undefined) => {
    const milliseconds =
      typeof timeout === "string"
        ? settings().tags.find(({ name }) => name === timeout)?.timeout
        : timeout;
    return milliseconds === undefined ? undefined : limitOf(milliseconds);
  };

  /** A BeforeAll or AfterAll run's limits (the context's maker's too). */
  const globalTimeouts = (defaults: DefaultTimeouts): Timeouts => ({
    globalHook:
      limitWritten(defaults.globalHook) ?? limitOf(settings().hookTimeout),
  });

  return {
    globalTimeouts,
    /** The limits of a scenario whose test has `tags` (a context it makes too: the first run does). */
    scenarioTimeouts: (
      defaults: DefaultTimeouts,
      tags: readonly string[],
    ): Timeouts => {
      const { hookTimeout, testTimeout, tags: definitions } = settings();
      const ofTags = tagsTimeout(tags, definitions);
      const shared = limitOf(ofTags ?? testTimeout);
      return {
        ...globalTimeouts(defaults),
        hook: limitWritten(defaults.hook) ?? limitOf(hookTimeout),
        step: ofTags === undefined ? (limitWritten(defaults.step) ?? 0) : 0,
        ...(shared > 0 && { scenario: shared }),
      };
    },
    /** `conventions`, the plugin's own reading a `timeout` that's a Vitest tag's name. */
    withTagTimeouts: (conventions: PluginConventions): PluginConventions => ({
      ...conventions,
      "@lotun/vitest-cucumber": {
        ...conventions["@lotun/vitest-cucumber"],
        timeoutOf: limitWritten,
      },
    }),
  };
};
