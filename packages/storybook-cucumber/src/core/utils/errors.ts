// The addon's errors in main: the plugin's kind (`pluginError`), the addon's name their prefix
// (`addonError`); about places in the user's files (`Located`): a reason at one place, or a reason
// about several (a list kind: the definitions a step matches and the step, two story steps and their
// scenario, two features' labels), each place what's there and its position. A list of reasons
// under a sentence (`locatedErrors`: a feature that can't be linked to its stories, every reason
// listed) is the addon's AggregateError, each reason a member: one at a place, an error there (its
// frame the place's); one about several, a list of its own, each place a member at its position. Main
// only.
import {
  errorList,
  placeError,
  pluginError,
  pluginErrors,
  type Position,
} from "@lotun/vitest-cucumber/internal/core";
import { packageName } from "../../utils/names.ts";

/** The addon's error: the plugin's (`pluginError`), the addon's name its prefix. */
export const addonError = (
  message: string,
  options: Omit<NonNullable<Parameters<typeof pluginError>[1]>, "owner"> = {},
) => pluginError(message, { ...options, owner: packageName });

/** A place in the user's files: what's there, as written, and its position. */
export interface Place {
  what: string;
  position: Position;
}

/**
 * A reason about the user's files: its sentence (what's wrong, then what to do), at one place
 * (`at`, a reason someone else wrote its `cause`), or about several (`places`, a list kind's: in a
 * stack's order, what it points to first, the line it comes from last).
 */
export type Located =
  | { message: string; at: Position; cause?: unknown }
  | { message: string; places: readonly Place[] };

/**
 * `error` without its frames (a copy: its prototype, its own properties, `stack` `""`), anything
 * else as it is: a reason someone else wrote as a cause, its frames theirs (the place is the
 * error's own frame).
 */
export const withoutFrames = (error: unknown) => {
  if (!(error instanceof Error)) {
    return error;
  }
  const { stack, ...descriptors } = Object.getOwnPropertyDescriptors(error);
  return Object.create(Object.getPrototypeOf(error) as object | null, {
    ...descriptors,
    stack: { value: "", configurable: true, writable: true },
  }) as Error;
};

/** The addon's error at one place (`at`): its frame the place's; `cause`, a reason someone else wrote. */
export const locatedError = (message: string, at: Position, cause?: unknown) =>
  addonError(message, { position: at, cause });

/** A reason as a member of its list: an error at its place, or a list of its places. */
const memberOf = (located: Located) =>
  "at" in located
    ? placeError({
        what: located.message,
        position: located.at,
        cause: located.cause,
      })
    : errorList(
        located.message,
        located.places.map((place) => placeError(place)),
      );

/** What tells two reasons apart: their sentences and places. */
const keyOf = (located: Located) =>
  JSON.stringify([
    located.message,
    "at" in located ? [located.at] : located.places,
  ]);

/**
 * The addon's error for the reasons `items` under `header`: a list (an AggregateError, its one
 * prefix), each reason a member (`memberOf`); one written twice (a Background's step reaches every
 * scenario), listed once.
 */
export const locatedErrors = (header: string, items: readonly Located[]) =>
  pluginErrors(
    header,
    [...new Map(items.map((item) => [keyOf(item), item])).values()].map(
      memberOf,
    ),
    { owner: packageName },
  );
