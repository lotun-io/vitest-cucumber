// Stories run from Storybook's UI (a case's `run`: `../../utils/cases.ts`), on the kept
// `storybook dev` server (`./storybookDev.ts`): Storybook's Vitest addon asked for them as its UI's
// run button does (the stories' ids; every one: none named), by its own request for a run from
// outside its UI, which it answers once the run ended (the button's event, `TRIGGER_RUN`, is what it
// sends on; that one has no answer). Asked from a page of the preview, whose channel the server
// hears as the UI's. Storybook starts its own Vitest at the first run, in a child process, kept
// until the server stops. What's read: Storybook's answer, each story's result as its sidebar gets
// it (`StoryRunResult`), and the run's tests, which the harness' plugin in that Vitest writes
// (`../../utils/storybookRunResults.ts`).
// Relies on the Vitest addon's internals (no semver; a change fails every case of the topic
// `storybookRun`): the two channel events, the answer's shape.
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { StoryRunResult } from "../../types/results.ts";
import {
  resultsFile,
  type WrittenResults,
} from "../../utils/storybookRunResults.ts";
import { openPreviewPage } from "./storybookPage.ts";
import { previewBrowser } from "./storybookPreview.ts";

/** How long a run may take until Storybook answers: its first starts its Vitest. */
const runTimeout = 60_000;

/** Storybook's answer, what the harness reads of it. */
interface Answer {
  status: string;
  error?: { message: string };
  result?: {
    componentTestStatuses: {
      storyId: string;
      value: string;
      description: string;
    }[];
    unhandledErrors: { message?: string }[];
  };
}

/** Storybook's words for a story's result, as Vitest's. */
const statuses: Record<string, string> = {
  "status-value:success": "passed",
  "status-value:error": "failed",
};

/** Asks the server at `url` to run the stories `storyIds` (none: every one), for its answer. */
const ask = async (url: string, storyIds: readonly string[] | undefined) => {
  const context = await (await previewBrowser()).newContext();
  try {
    const { page } = await openPreviewPage(context, `${url}/iframe.html`);
    await page.waitForFunction(
      () => "__STORYBOOK_ADDONS_CHANNEL__" in globalThis,
    );
    return await page.evaluate(
      ({ ids, timeout }) =>
        new Promise<Answer>((resolve) => {
          const channel = (
            globalThis as unknown as {
              __STORYBOOK_ADDONS_CHANNEL__: {
                on: (type: string, listener: (answer: Answer) => void) => void;
                emit: (type: string, payload: unknown) => void;
              };
            }
          ).__STORYBOOK_ADDONS_CHANNEL__;
          channel.on("storybook/test/trigger-test-run-response", resolve);
          channel.emit("storybook/test/trigger-test-run-request", {
            requestId: "e2e",
            actor: "e2e",
            storyIds: ids,
          });
          setTimeout(
            () => resolve({ status: `no answer in ${String(timeout)} ms` }),
            timeout,
          );
        }),
      { ids: storyIds && [...storyIds], timeout: runTimeout },
    );
  } finally {
    await context.close();
  }
};

/**
 * The stories `storyIds` (none: every one) run by the server at `url` on the project in `dir`: the
 * run's tests and files, and each story's result in Storybook. Throws if Storybook couldn't run
 * them, or has an error no test has.
 */
export const runStories = async (
  dir: string,
  url: string,
  storyIds: readonly string[] | undefined,
) => {
  const file = path.join(dir, resultsFile);
  await rm(file, { force: true });
  const { status, error, result } = await ask(url, storyIds);
  if (status !== "completed" || !result) {
    throw new Error(
      `Storybook didn't run the stories (${status}): ${error?.message ?? "no reason given"}`,
    );
  }
  if (result.unhandledErrors.length > 0) {
    throw new Error(
      `Storybook's run has errors of no test:\n${result.unhandledErrors.map(({ message }) => message ?? "(no message)").join("\n")}`,
    );
  }
  const { tests, files } = JSON.parse(
    await readFile(file, "utf8"),
  ) as WrittenResults;
  return {
    tests: new Map(tests),
    files: new Map(files),
    storyResults: new Map(
      result.componentTestStatuses.map(
        ({ storyId, value, description }): [string, StoryRunResult] => [
          storyId,
          {
            status: statuses[value] ?? value,
            error: stripVTControlCharacters(description),
          },
        ],
      ),
    ),
  };
};
