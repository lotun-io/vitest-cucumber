// A run's limits (the runtime's `Timeouts`), of Vitest's settings and the project's `.timeouts()`
// (`defineSupport`'s builder): a project's default where it gave one, else Vitest's `hookTimeout`
// for every hook, maker and transformer, and the scenario's test timeout, shared by what has no
// limit of its own. A scenario's test timeout is found as Vitest 5.1.2 finds a test's
// (`createSuiteCollector`): of its tags' definitions with a `timeout`, the one of highest priority
// (the lowest number), the last of equal ones, else `testTimeout`; one a tag gave stands in for the
// project's `step` too. A `timeout` that's a tag's name, a definition's or a project's default, is
// that tag's `timeout`; a name that's no tag's, or a tag without one, is the user's error at its call
// as the support code loads. One error for both: every tag a feature file has is declared to Vitest
// (`../../core/plugin/tags.ts`), so which of the two it is depends on what the features happen to
// use. Where the settings come from is the host's (Vitest's hosts: `../vitest/limits.ts`).
// Vitest-free (ESLint's rule for `platform/`).
import { RuntimeError, type Timeouts } from "@lotun/cucumber-runtime";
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
  /** The `timeout` of Vitest's tag `tag`, if there's one. */
  const timeoutOfTag = (tag: string) =>
    settings().tags.find(({ name }) => name === tag)?.timeout;

  /** Refuses a `timeout` (`what`) that names no tag with one: the user's error, its frames `stack`'s. */
  const checkTag = (timeout: unknown, what: string, stack?: string) => {
    if (typeof timeout === "string" && timeoutOfTag(timeout) === undefined) {
      const name = JSON.stringify(timeout);
      throw new RuntimeError(
        `${what} ${name} should be a tag with a timeout.\nAdd it to \`tags\` in your Vitest config: { name: ${name}, timeout: 30_000 }`,
        { kind: "user", stack },
      );
    }
  };

  /**
   * A call's reader `read`, the `timeout` it read checked; the call as its error names it, `nameOf`'s:
   * its method, a builder's its own (`world`).
   */
  const checked =
    <Read extends { timeout?: unknown }>(
      read: (method: string, args: unknown[]) => Read,
      nameOf: (method: string, call: Read) => string = (method) => method,
    ) =>
    (method: string, args: unknown[]) => {
      const call = read(method, args);
      checkTag(call.timeout, `${nameOf(method, call)}'s timeout option`);
      return call;
    };

  /** The limit a `timeout` written in the support code sets: a number, or a Vitest tag's name, its `timeout`. */
  const limitWritten = (timeout: number | string | undefined) => {
    const milliseconds =
      typeof timeout === "string" ? timeoutOfTag(timeout) : timeout;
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
    /**
     * `conventions`, the plugin's own reading a `timeout` that's a Vitest tag's name, each checked as its
     * call is read (the runtime gives the error the call's frames).
     */
    withTagTimeouts: (conventions: PluginConventions): PluginConventions => {
      const own = conventions["@lotun/vitest-cucumber"];
      const readers = own.parseArguments;
      return {
        ...conventions,
        "@lotun/vitest-cucumber": {
          ...own,
          parseArguments: {
            ...readers,
            step: checked(readers.step),
            scenarioHook: checked(readers.scenarioHook),
            stepHook: checked(readers.stepHook),
            runHook: checked(readers.runHook),
            parameterType: checked(
              readers.parameterType,
              (_method, { name }) => `parameterType("${name}")`,
            ),
            makeWorld: checked(readers.makeWorld, () => "world"),
            makeContext: checked(readers.makeContext, () => "context"),
          },
          timeoutOf: limitWritten,
        },
      };
    },
    /** Checks the project's `defaults`, set at `stack` (`Host["checkDefaults"]`). */
    checkDefaults: (defaults: DefaultTimeouts, stack: string) => {
      for (const [name, timeout] of Object.entries(defaults)) {
        checkTag(timeout, `timeouts' ${name}`, stack);
      }
    },
  };
};
