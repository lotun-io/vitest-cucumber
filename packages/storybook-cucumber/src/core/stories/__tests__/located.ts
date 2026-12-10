import type { Position } from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { Located } from "../../utils/errors.ts";

/** A position as a line: `path:line`, its path from `root` (one outside it as it is). */
const lineOf =
  (root: string) =>
  ({ file, line }: Position) =>
    `${file.startsWith(`${root}${path.sep}`) ? path.relative(root, file).replaceAll(path.sep, "/") : file}:${String(line)}`;

/**
 * A reason as the tests compare it: its sentence and its places as lines (`path:line`, from
 * `root`); a list kind's what's there apart (`what`).
 */
export const asLines = (root: string) => (located: Located) =>
  "at" in located
    ? { message: located.message, at: [lineOf(root)(located.at)] }
    : {
        message: located.message,
        at: located.places.map(({ position }) => lineOf(root)(position)),
      };
