// A page's stack frame as the place of a support code call: its file from the project's root, one
// outside it (a package's) as it is, as node mode's. Vitest's page (`./locate.ts`) and a dev server's
// (`./devServerLocate.ts`). Main only.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import path from "node:path";
import { slash } from "../../utils/slash.ts";

/** The place of `frame`, its first of a parsed stack (`null`: it has none), from `root`. */
export const placeFrom = (
  root: string,
  frame: { file: string; line: number; column: number } | undefined,
): DefinitionLocation | null => {
  if (!frame) {
    return null;
  }
  const { file, line, column } = frame;
  const relative = path.relative(root, file);
  const isOutside = relative.startsWith("..") || path.isAbsolute(relative);
  return { uri: slash(isOutside ? file : relative), line, column };
};
