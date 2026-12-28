// The six kinds of hooks, and how a group of one kind runs (`runHooks`): a run's BeforeAll and
// AfterAll hooks (`../runner.ts`), a scenario's Before and After hooks, a step's BeforeStep and
// AfterStep hooks (`../scenario/scenarioHooks.ts`). Each surrounds what it's for: the hooks before it, then
// it, then the hooks that clean up. Anywhere.
import { TestStepResultStatus } from "@cucumber/messages";
import type { CurrentDefinition } from "../../types/around.ts";
import type { SkipRemainingHooks } from "../../types/convention.ts";
import type { Timeouts } from "../../types/run.ts";
import type { OwnTimeout } from "../../types/supportCode.ts";
import type { SharedTime } from "./sharedTime.ts";
import { functionLimit, type RunBounds } from "./userCode.ts";

export type HookKind = Extract<
  CurrentDefinition["kind"],
  "BeforeAll" | "Before" | "BeforeStep" | "AfterStep" | "After" | "AfterAll"
>;

interface HookRules {
  /**
   * Whether it cleans up: it runs whatever failed before it (but for a builder whose World or
   * context wasn't made), and no cancel stops it. One that doesn't is skipped after either.
   */
  cleansUp: boolean;
  /** The setting that says whether a failed one skips the ones left of its group. */
  skipsRemaining: keyof SkipRemainingHooks;
  /** Its limit, without a timeout of its own. */
  limit: (timeouts: Timeouts) => number | undefined;
}

const hookRules: Record<HookKind, HookRules> = {
  BeforeAll: {
    cleansUp: false,
    skipsRemaining: "beforeAll",
    limit: ({ globalHook }) => globalHook,
  },
  Before: {
    cleansUp: false,
    skipsRemaining: "before",
    limit: ({ hook }) => hook,
  },
  BeforeStep: {
    cleansUp: false,
    skipsRemaining: "beforeStep",
    limit: ({ hook }) => hook,
  },
  AfterStep: {
    cleansUp: true,
    skipsRemaining: "afterStep",
    limit: ({ hook }) => hook,
  },
  After: {
    cleansUp: true,
    skipsRemaining: "after",
    limit: ({ hook, afterHook }) => afterHook ?? hook,
  },
  AfterAll: {
    cleansUp: true,
    skipsRemaining: "afterAll",
    limit: ({ globalHook }) => globalHook,
  },
};

/** What a hook of `kind` is given of its run's `bounds`: no cancel, if it cleans up. */
export const hookBounds = (kind: HookKind, bounds: RunBounds): RunBounds =>
  hookRules[kind].cleansUp ? { ...bounds, signal: undefined } : bounds;

/**
 * The limit of a hook of `kind`: its own timeout, else its kind's; with neither, what's left of the
 * time it `shares`.
 */
export const hookLimit = (
  kind: HookKind,
  own: OwnTimeout | undefined,
  timeouts: Timeouts,
  shares?: () => SharedTime | undefined,
) =>
  functionLimit({
    kind: "hook",
    own,
    fallback: hookRules[kind].limit(timeouts),
    ...(shares && { shares }),
  });

/** What decides whether a run's, or a scenario's, hooks run. */
export interface HookRun {
  /** A dry run: none does. */
  dryRun: boolean;
  skipRemainingHooks: SkipRemainingHooks;
  /** The builders whose World (a scenario's) or context (a run's) wasn't made: a maker failed. */
  unmade: ReadonlySet<object | undefined>;
  /** Whether a cancel stopped something: what doesn't clean up is skipped. */
  isCancelled: () => boolean;
}

/**
 * Whether a hook that ended with `status` stops the rest of its group. One that prepares: any that
 * didn't pass (it returned "skipped" or "pending": nothing is left to prepare for). One that cleans
 * up: a failed one alone.
 */
const stopsGroup = (
  { cleansUp }: HookRules,
  status: TestStepResultStatus | undefined,
) =>
  cleansUp
    ? status === TestStepResultStatus.FAILED
    : status !== TestStepResultStatus.PASSED;

/**
 * Runs `hooks`, a group of `kind`, in turn: `runHook` runs each, or, told so (`skip`), says it's
 * skipped; it gives back the hook's status.
 */
export const runHooks = async <Hook extends { builder?: object | undefined }>(
  kind: HookKind,
  hooks: readonly Hook[],
  { dryRun, skipRemainingHooks, unmade, isCancelled }: HookRun,
  runHook: (
    hook: Hook,
    skip: boolean,
  ) => Promise<TestStepResultStatus | undefined>,
) => {
  const rules = hookRules[kind];
  const { cleansUp, skipsRemaining } = rules;
  let groupStopped = false;
  for (const hook of hooks) {
    const canRun = cleansUp
      ? !unmade.has(hook.builder)
      : unmade.size === 0 && !isCancelled();
    const skip =
      dryRun || !canRun || (groupStopped && skipRemainingHooks[skipsRemaining]);
    const status = await runHook(hook, skip);
    groupStopped ||= stopsGroup(rules, status);
  }
};
