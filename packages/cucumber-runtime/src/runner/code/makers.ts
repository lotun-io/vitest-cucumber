// The run's contexts and a scenario's Worlds, each builder's its own: an extension's
// (its `makeContext` and `makeWorld` calls), then the project's (its own calls, else what the run
// starts with, `Settings`), one list per kind, the project's simply the last, its builder
// `undefined`.
//
// - Order: the extensions' in their calls' order (an extension's after those it extends), one at a
//   time, each awaited. Each maker is given what its builder extends by the names it gave
//   (`extensions`, a plain object: each one's context, or World; `undefined` for one without that
//   maker) and its own signal; a context's the world parameters (the runtime's copy, as it is: what
//   it changes on them, every later World's own clone has); a World's its own builder's context,
//   with the world parameters and the runtime's `attach` (`WorldRun`).
// - Each runs as a hook does (`./userCode.ts`): its own timeout, else its kind's limit, a context's
//   `globalHook`, a World's `hook` (with neither, the scenario's time shared); a cancel stops it.
// - The first to fail ends it: the later ones don't run, and their builders' own, as the failed
//   one's, wasn't made (`Made["unmade"]`: no hook gets one that isn't there, `./hooks.ts`).
// Anywhere.
import type { SettingInfo } from "../../types/around.ts";
import type { RecordAttachment } from "../../types/attachments.ts";
import type { Settings } from "../../types/convention.ts";
import type {
  ExtensionObjects,
  MakerCall,
  SupportCode,
} from "../../types/supportCode.ts";
import type { SharedTime } from "./sharedTime.ts";
import {
  type FailedOutcome,
  functionLimit,
  type RunBounds,
  runUserCode,
} from "./userCode.ts";

/** What the makers of a kind made: each builder's own (`undefined` the support's). */
export interface Made {
  /** `builder`'s own: `undefined` where it has none. */
  of(builder: object | undefined): unknown;
  /** The first failure, if one failed. */
  failure?: FailedOutcome;
  /** The builders whose own wasn't made then: the failing one's, the later ones'. */
  unmade: ReadonlySet<object | undefined>;
}

/** Nothing made: a dry run's, or no maker at all. */
export const nothingMade: Made = { of: () => undefined, unmade: new Set() };

/** A builder's maker; what the run starts with has no call. */
type Maker<Make> = Pick<MakerCall<Make>, "make"> &
  Partial<MakerCall<Make>> & { builder: object | undefined };

/** The makers of a kind in the order they run: `made`'s extensions', the project's (else `initial`). */
const inOrder = <Make>(
  made: ReadonlyMap<object | undefined, MakerCall<Make>>,
  initial: Make | undefined,
): Maker<Make>[] => {
  const project = made.get(undefined) ?? (initial && { make: initial });
  return [
    ...[...made]
      .filter(([builder]) => builder !== undefined)
      .map(([builder, call]) => ({ ...call, builder })),
    ...(project ? [{ ...project, builder: undefined }] : []),
  ];
};

/** The support code's makers, with the settings'. */
export const createMakers = ({
  support: { contextMakers, worldMakers, named },
  settings: { makeContext, makeWorld },
  worldParameters,
  attach,
}: {
  support: SupportCode;
  /** What the run starts with: the project's own makers, where it makes no call. */
  settings: Pick<Settings, "makeContext" | "makeWorld">;
  worldParameters: unknown;
  attach: RecordAttachment;
}) => {
  const contexts = inOrder(contextMakers, makeContext);
  const worlds = inOrder(worldMakers, makeWorld);

  /** Runs `makers`, of `kind`, in turn, each called by `callOf`, until one fails. */
  const runMakers = async <Make>(
    kind: SettingInfo["kind"],
    makers: readonly Maker<Make>[],
    callOf: (
      make: Make,
      builder: object | undefined,
      given: { extensions: ExtensionObjects; signal: AbortSignal },
    ) => unknown,
    limit: Pick<Parameters<typeof functionLimit>[0], "fallback" | "shares">,
    bounds: RunBounds,
  ): Promise<Made> => {
    const made = new Map<object | undefined, unknown>();
    const of: Made["of"] = (builder) => made.get(builder);
    /** What `builder` extends, by the names it gave. */
    const extensionsOf = (builder: object | undefined): ExtensionObjects =>
      Object.fromEntries(
        [...(named.get(builder) ?? [])].map(([name, extension]) => [
          name,
          of(extension),
        ]),
      );
    for (const [index, maker] of makers.entries()) {
      const { builder, make, sourceReference, ownTimeout } = maker;
      const outcome = await runUserCode({
        fn: (signal) =>
          callOf(make, builder, {
            extensions: extensionsOf(builder),
            signal: signal as AbortSignal,
          }),
        call: (signal) => ({ args: [signal], thisArg: undefined }),
        definition: { kind, ...(sourceReference && { sourceReference }) },
        limitOf: functionLimit({ kind: "hook", own: ownTimeout, ...limit }),
        bounds,
        callback: false,
      });
      if (outcome.failure) {
        return {
          of,
          failure: outcome,
          unmade: new Set(makers.slice(index).map((left) => left.builder)),
        };
      }
      made.set(builder, outcome.result);
    }
    return { of, unmade: new Set() };
  };

  return {
    /** Whether a scenario has a World to make: it needs the run's contexts then. */
    makesWorlds: worlds.length > 0,
    /** Makes the run's contexts. */
    makeContexts: (bounds: RunBounds) =>
      runMakers(
        "Context",
        contexts,
        (make, _builder, given) =>
          make({ ...given, parameters: worldParameters }),
        { fallback: bounds.timeouts.globalHook },
        bounds,
      ),
    /** Makes a scenario's Worlds, given the run's contexts and the scenario's time, if it has one. */
    makeWorlds: (
      runContexts: Made,
      bounds: RunBounds,
      scenarioTime: SharedTime | undefined,
    ) =>
      runMakers(
        "World",
        worlds,
        (make, builder, given) =>
          make(runContexts.of(builder), {
            ...given,
            parameters: worldParameters,
            attach,
          }),
        { fallback: bounds.timeouts.hook, shares: () => scenarioTime },
        bounds,
      ),
  };
};
