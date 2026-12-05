// The support code's calls located, once it has loaded: each call's place its stack's first frame,
// as its host reads it (`Host["locate"]`: node mode's worker itself, its stacks mapped already; a
// page by asking main, which has the source maps), from the project's root. And `defineSupport`
// once per project: a second call is the plugin's error at both calls' places (its frames none: two
// places, no frame is the right one). And each call's recorded frame by its place (`callFramesOf`:
// a hook's error's frame, `../scenario/outcome.ts`). Anywhere.
import type { DefinitionLocation, SupportCall } from "@lotun/cucumber-runtime";
import { pluginError } from "../../utils/errors.ts";
import { framesOf } from "../../utils/stackFrames.ts";
import type { Recorded } from "../support/recording.ts";

/** Where each stack's first frame is (from the project's root), in order; `undefined` if nowhere. */
export type Locate = (
  stacks: readonly string[],
) => Promise<(DefinitionLocation | undefined)[]>;

/** A place as the plugin's errors write it: `uri:line`. */
const placeOf = (location: DefinitionLocation | undefined) =>
  location ? `${location.uri}:${String(location.line)}` : "unknown";

/** The recorded calls, each with its place; `defineSupport` called twice, the plugin's error. */
export const locateCalls = async (
  { calls, supportStacks }: Recorded,
  locate: Locate,
): Promise<SupportCall[]> => {
  const [first, second] = supportStacks;
  const stacks = calls.map(({ stack }) => stack ?? "");
  const locations = await locate(
    second === undefined || first === undefined
      ? stacks
      : [...stacks, first, second],
  );
  if (first !== undefined && second !== undefined) {
    throw pluginError("defineSupport is called twice, keep one", {
      at: locations.slice(stacks.length).map((location) => ({
        place: placeOf(location),
        what: "defineSupport",
      })),
    });
  }
  return calls.map((call, index) => {
    const location = locations[index];
    return location ? { ...call, location } : call;
  });
};

/** A place as a key: `uri:line:column`. */
export const placeKey = (uri: string, line: number, column: number) =>
  `${uri}:${String(line)}:${String(column)}`;

/** Each located call's recorded frame (its stack's first, as recorded), by its place. */
export const callFramesOf = (calls: readonly SupportCall[]) =>
  new Map(
    calls.flatMap(({ location, stack }) => {
      const [frame] = framesOf(stack ?? "").frames;
      return location && frame !== undefined
        ? [[placeKey(location.uri, location.line, location.column), frame]]
        : [];
    }),
  );
