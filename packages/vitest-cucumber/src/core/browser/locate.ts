// Main's side of the page's `vitestCucumberLocate` (`../../types/commands.ts`): each stack's first
// frame, parsed and mapped as Vitest maps a page's errors (`project.browser.parseStacktrace`: its
// server's source maps, a served URL as its file; Safari's of a file outside the project's folder too:
// `./servedFrames.ts`), none of its default ignored frames (as node
// mode's: `../../worker/node/host.ts`), from the project's root. Main only.
import type { BrowserCommand } from "vitest/node";
import type { LocateCommand } from "../../types/commands.ts";
import { placeFrom } from "./placeFrom.ts";
import { frameLookup } from "./servedFrames.ts";

export const vitestCucumberLocate: BrowserCommand<Parameters<LocateCommand>> = (
  { project },
  stacks,
) => {
  const { browser } = project;
  const options = {
    ignoreStackEntries: [],
    ...(browser && frameLookup(browser)),
  };
  return stacks.map((stack) =>
    placeFrom(project.config.root, browser?.parseStacktrace(stack, options)[0]),
  );
};
