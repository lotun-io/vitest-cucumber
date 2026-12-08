// The preview's printers of an error and its cause chain (what `./details.ts` gives an error's
// members and causes). In `storybook dev`, the dev server's (`./devServer.ts`; the plugin's
// `devServerPrinter`, Vitest's printer, the page's frames mapped by the server's source maps): a
// print without an answer fails, the error then thrown as it is. Without a dev server (a static
// build), the page's own (the user's call 2026-12-08: a build's stories were tested before, so a
// simple one): each error's `Name: message`, its stack's frames as they are (unfiltered, unmapped:
// the built assets'), its diff (made in the page, `diffedPrinter`; its colours taken off, as the dev
// server's text has none), then each cause, `Caused by: ` as Vitest writes it (a cause that isn't an
// error, a cycle's `[Circular]`, as text). Either is given the errors with their diffs made in the
// page (`diffedPrinter`): the values are there (the plugin's copies, `copyOf`, carry the originals),
// the dev server gets JSON. The preview only.
import {
  type ChainPrinter,
  diffOf,
  framesOf,
  messageOf,
  nameOf,
} from "@lotun/vitest-cucumber/internal/platform";
import { askDevServer, hasDevServer } from "./devServer.ts";

/** The dev server's printer, if the page has a dev server. */
export const devPrinter = (): ChainPrinter | undefined =>
  hasDevServer()
    ? async (error, { codeFrame }) => {
        const text = await askDevServer(
          "print",
          { error, codeFrame },
          "print an error's details",
        );
        if (text === undefined) {
          throw new Error("the dev server didn't print the error");
        }
        return text;
      }
    : undefined;

/** An ANSI colour code (the diff's). */
const ansiColour = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** `error[key]` if it's text, else `""`. */
const textOf = (error: object, key: string) => {
  const value: unknown = Reflect.get(error, key);
  return typeof value === "string" ? value : "";
};

/** One error of a chain: `Name: message`, its frames, its diff. */
const rawText = (error: object) => {
  const name = nameOf(error);
  const message = messageOf(error);
  const header = message === "" ? name : `${name}: ${message}`;
  const { frames } = framesOf(textOf(error, "stack"));
  const diff = textOf(error, "diff").replace(ansiColour, "");
  return [[header, ...frames].join("\n"), ...(diff === "" ? [] : [diff])].join(
    "\n\n",
  );
};

/** The page's own printer: each error of the chain as it is, its causes after it. */
export const rawPrinter: ChainPrinter = (error) => {
  const blocks = [rawText(error)];
  let cause: unknown = Reflect.get(error, "cause");
  while (cause !== undefined) {
    if (typeof cause !== "object" || cause === null) {
      blocks.push(`Caused by: ${String(cause as string)}`);
      break;
    }
    blocks.push(`Caused by: ${rawText(cause)}`);
    cause = Reflect.get(cause, "cause");
  }
  return Promise.resolve(blocks.join("\n\n"));
};

/**
 * `print`, each error of the chain it's given first given its diff (`diffOf`, as Vitest's runner
 * makes it in a worker; the default diff options: a page has no project) and its values taken off
 * (the copies the tree gives a printer: the user's errors untouched).
 */
export const diffedPrinter =
  (print: ChainPrinter): ChainPrinter =>
  (error, options) => {
    for (
      let each: unknown = error;
      typeof each === "object" && each !== null;
      each = Reflect.get(each, "cause")
    ) {
      const diff = diffOf(each);
      for (const key of ["expected", "actual", "showDiff"]) {
        Reflect.deleteProperty(each, key);
      }
      if (diff !== undefined) {
        Reflect.set(each, "diff", diff);
      }
    }
    return print(error, options);
  };
