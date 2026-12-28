// Main's side of the page's `vitestCucumberLocate` (`../../types/commands.ts`): each stack's first
// frame, parsed and mapped as Vitest maps a page's errors (`project.browser.parseStacktrace`: its
// server's source maps, a served URL as its file), none of its default ignored frames (as node
// mode's: `../../worker/node/host.ts`), from the project's root. Main only.
import path from "node:path";
import type { BrowserCommand } from "vitest/node";
import type { LocateCommand } from "../../types/commands.ts";
import { slash } from "../../utils/slash.ts";

export const vitestCucumberLocate: BrowserCommand<Parameters<LocateCommand>> = (
  { project },
  stacks,
) =>
  stacks.map((stack) => {
    const [first] =
      project.browser?.parseStacktrace(stack, { ignoreStackEntries: [] }) ?? [];
    if (!first) {
      return null;
    }
    // A file outside the root (a package's) as it is, as node mode's.
    const relative = path.relative(project.config.root, first.file);
    return {
      uri: slash(
        relative.startsWith("..") || path.isAbsolute(relative)
          ? first.file
          : relative,
      ),
      line: first.line,
      column: first.column,
    };
  });
