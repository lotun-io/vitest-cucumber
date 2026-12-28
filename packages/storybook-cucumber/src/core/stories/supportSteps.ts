// Storybook: the support files' Storybook steps (`./storybookSteps.ts`), each file read and
// scanned for them, its scan kept by its text in the caller's cache (`scansByText`: a project's
// plans keep one, `./storybookPlans.ts`; only a changed file is scanned again). Main only.
import { fileCache } from "@lotun/vitest-cucumber/internal/core";
import { readFile } from "node:fs/promises";
import { locatedError } from "../utils/errors.ts";
import { fileErrorReason } from "../utils/fileErrorReason.ts";
import { scanSupportCode, storybookStepsOf } from "./storybookSteps.ts";

/** A cache of support files' scans, each kept by its file's text (its places by its full path). */
export const scansByText = () =>
  fileCache<ReturnType<typeof scanSupportCode>>();

/**
 * The Storybook steps of `supportFiles` (each one read; scanned unless `scans` has its text),
 * each at its position (its file's absolute path).
 */
export const storybookStepsOfFiles = async (
  supportFiles: string[],
  scans = scansByText(),
) =>
  storybookStepsOf(
    await Promise.all(
      supportFiles.map(async (file) => {
        // One that can't be read: every Storybook feature's error (the plugin's, at the file).
        const content = await readFile(file, "utf8").catch((error: unknown) => {
          throw locatedError(
            `the support file can't be read (${fileErrorReason(error)})`,
            { file, line: 1, column: 1 },
          );
        });
        return scans(file, content, () => scanSupportCode(content, file));
      }),
    ),
  );
