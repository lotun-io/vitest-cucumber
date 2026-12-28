// The stories' unit tests' errors as they compare them: each with its places as `path:line`, its cause.
import type { Position } from "@lotun/vitest-cucumber/internal/core";
import { slash } from "../../../utils/slash.ts";
import type { Located } from "../../utils/errors.ts";

/**
 * A position as a line: `path:line`, its path from `root` (one outside it as it is), compared with
 * `/` (a test's root and a position's path may have Windows' `\`).
 */
const lineOf =
  (root: string) =>
  ({ file, line }: Position) => {
    const from = `${slash(root)}/`;
    const at = slash(file);
    return `${at.startsWith(from) ? at.slice(from.length) : file}:${String(line)}`;
  };

/**
 * A reason as the tests compare it: its sentence and its places as lines (`path:line`, from
 * `root`), its cause, if it has one; a list kind's what's there apart (`what`).
 */
export const asLines = (root: string) => (located: Located) =>
  "at" in located
    ? {
        message: located.message,
        at: [lineOf(root)(located.at)],
        ...(located.cause !== undefined && { cause: located.cause }),
      }
    : {
        message: located.message,
        at: located.places.map(({ position }) => lineOf(root)(position)),
      };
