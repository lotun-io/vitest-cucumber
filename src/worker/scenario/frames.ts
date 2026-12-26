// The frames a run's failures are given: a Gherkin step's line in its feature file, a definition's
// place (its call's frame as recorded). Anywhere.
import type { Location } from "@cucumber/messages";
import type { CallFrame, StepFrame } from "../errors/stacks.ts";
import { placeKey } from "../platform/locate.ts";

/** What a definition's frame is found in: the project's root (with `/`), each call's frame by its place. */
export interface DefinitionPlaces {
  root: string;
  /** `../platform/locate.ts`'s `callFramesOf`. */
  callFrames: ReadonlyMap<string, string>;
}

/** A file's path: `uri` from the project's `root`, or already absolute (a definition outside it). */
const pathOf = (root: string, uri: string) =>
  uri.startsWith("/") || /^[A-Za-z]:\//.test(uri) ? uri : `${root}/${uri}`;

/** A frame at `location`, a line of the feature file `uri`. */
export const stepFrame = (
  { root, uri }: { root: string; uri: string },
  { line, column = 1 }: Location,
): StepFrame => ({ file: pathOf(root, uri), line, column });

/**
 * A definition's frame, at `location` in support file `uri`: its call's as recorded
 * (`callFrames`), else at its place.
 */
export const definitionFrame = (
  { root, callFrames }: DefinitionPlaces,
  uri: string,
  { line, column = 1 }: Location,
): StepFrame | CallFrame => {
  const call = callFrames.get(placeKey(uri, line));
  return call === undefined
    ? { file: pathOf(root, uri), line, column }
    : { call };
};
