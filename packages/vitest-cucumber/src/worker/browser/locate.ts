// Where the page's support code calls were made: their stacks sent to main
// (`vitestCucumberLocate`, `../../core/browser/locate.ts`), which maps each first frame to its
// source (the page's frames are the served modules' URLs). Browser-safe.
import { commands } from "vitest/browser";
import type {} from "../../types/commands.ts";
import type { Locate } from "../platform/locate.ts";

export const locateInMain: Locate = async (stacks) =>
  stacks.length === 0
    ? []
    : (await commands.vitestCucumberLocate(stacks)).map(
        (location) => location ?? undefined,
      );
