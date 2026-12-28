// The support code's calls located, once it has loaded: each call's place its stack's first frame,
// as its host reads it (`Host["locate"]`: node mode's worker itself, its stacks mapped already; a
// page by asking main, which has the source maps), from the project's root. And `defineSupport`
// once per project: a second call is the plugin's error, a list of both calls (each a member, its
// frames its call's recorded stack, mapped where it's printed). And each call's recorded frame by
// its place (`callFramesOf`:
// a hook's error's frame, `../scenario/outcome.ts`). Anywhere.
import type { DefinitionLocation, SupportCall } from "@lotun/cucumber-runtime";
import { placeError, pluginErrors } from "../../utils/errors.ts";
import { framesOf } from "../../utils/stackFrames.ts";
import type { Recorded } from "../support/recording.ts";

/** Where each stack's first frame is (from the project's root), in order; `undefined` if nowhere. */
export type Locate = (
  stacks: readonly string[],
) => Promise<(DefinitionLocation | undefined)[]>;

/** The recorded calls, each with its place; `defineSupport` called twice, the plugin's error. */
export const locateCalls = async (
  { calls, supportStacks }: Recorded,
  locate: Locate,
): Promise<SupportCall[]> => {
  if (supportStacks.length > 1) {
    throw pluginErrors(
      "defineSupport is called twice, keep one",
      supportStacks.map((stack) =>
        placeError({ what: "defineSupport", stack }),
      ),
    );
  }
  const locations = await locate(calls.map(({ stack }) => stack ?? ""));
  return calls.map((call, index) => {
    const location = locations[index];
    return location ? { ...call, location } : call;
  });
};

/** A place as a key: `uri:line` (a definition's place has no column: cucumber's messages' don't). */
export const placeKey = (uri: string, line: number) => `${uri}:${String(line)}`;

/**
 * Each located call's recorded frame (its stack's first, as recorded), by its place; of several on
 * one line, the last's.
 */
export const callFramesOf = (calls: readonly SupportCall[]) =>
  new Map(
    calls.flatMap(({ location, stack }) => {
      const [frame] = framesOf(stack ?? "").frames;
      return location && frame !== undefined
        ? [[placeKey(location.uri, location.line), frame]]
        : [];
    }),
  );
