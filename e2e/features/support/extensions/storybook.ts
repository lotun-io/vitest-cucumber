// Storybook's own UI on the case's project (`./project.ts`): built (`../storybookPreview.ts`) or served
// by a kept `storybook dev` (`../storybookDev.ts`), its stories read, or run in the Vitest it starts,
// and the checks of what it showed (`../../../utils/expect/`). And what either host has, Vitest
// (`./vitest.ts`) or Storybook: a file saved or deleted while it runs, a file it wrote.
import { createExtension } from "@lotun/vitest-cucumber";
import type { StorybookWorld } from "../../../types/worlds.ts";
import { defineStorybookChecks } from "../../../utils/expect/index.ts";
import { openStoryIn } from "../../../utils/expect/openStory.ts";
import { fileTextOf } from "../../../utils/gherkin.ts";
import {
  caseEnded,
  changeServed,
  closeDevServer,
  IndexFailed,
  runServed,
  serveStorybook,
} from "../storybookDev.ts";
import {
  BuildFailed,
  buildStorybook,
  closePreviewBrowser,
} from "../storybookPreview.ts";
import { changeWatched } from "../watch.ts";
import { project } from "./project.ts";
import { vitest } from "./vitest.ts";

/** A watched project's file saved (`text`) or deleted (none): Vitest's run, or the dev server's stories. */
const change = async (
  world: StorybookWorld,
  file: string,
  text: string | undefined,
) => {
  if (!world.served) {
    world.vitest.run = await changeWatched(file, text);
    return;
  }
  world.preview = undefined;
  world.indexError = undefined;
  world.vitest.run = undefined;
  world.storyResults = undefined;
  try {
    world.preview = await changeServed(file, text);
  } catch (error) {
    if (!(error instanceof IndexFailed)) {
      throw error;
    }
    world.indexError = error.answer.text;
  }
};

/** The served project's stories run as from Storybook's UI (`storyIds` none: every one). */
const runFromUI = async (
  world: StorybookWorld,
  storyIds?: readonly string[],
) => {
  const { run: ran, storyResults } = await runServed(storyIds);
  world.vitest.run = ran;
  world.storyResults = storyResults;
};

export const storybook = createExtension((eb) =>
  eb
    .extend({ project, vitest })
    .world(({ extensions }): StorybookWorld => ({
      project: extensions.project,
      vitest: extensions.vitest,
      preview: undefined,
      buildError: undefined,
      indexError: undefined,
      storyResults: undefined,
      served: false,
      keptOpen: undefined,
    }))
    .define(({ When, Before, After, AfterAll }) => {
      // The story a dev server keeps open for the case: the one its own checks name.
      Before(({ world, scenario }) => {
        world.keptOpen = openStoryIn(scenario.pickle.steps);
      });

      When("I save the file {string}:", ({ world, step }, file) =>
        change(world, file, fileTextOf(step.docString?.content)),
      );

      When("I delete the file {string}", ({ world }, file) =>
        change(world, file, undefined),
      );

      // The `storybook-ui-build` mode: `storybook build`, then each feature story read in the built preview.
      When("I build its Storybook", async ({ world }) => {
        try {
          world.preview = await buildStorybook({
            config: world.project.config,
            files: world.project.files,
            defaultLinks: world.project.defaultLinks,
          });
        } catch (error) {
          if (!(error instanceof BuildFailed)) {
            throw error;
          }
          world.buildError = error.message;
        }
      });

      // The `storybook-ui-dev` mode: the case served by the worker's kept `storybook dev`, then each feature
      // story read in its preview.
      When("I start its Storybook dev server", async ({ world }) => {
        world.served = true;
        try {
          world.preview = await serveStorybook({
            config: world.project.config,
            files: world.project.files,
            defaultLinks: world.project.defaultLinks,
            keptOpen: world.keptOpen,
          });
        } catch (error) {
          if (!(error instanceof IndexFailed)) {
            throw error;
          }
          world.indexError = error.answer.text;
        }
      });

      When("I run every story from Storybook's UI", ({ world }) =>
        runFromUI(world),
      );

      When("I run these stories from Storybook's UI:", ({ world, step }) =>
        runFromUI(world, step.dataTable?.raw().flat() ?? []),
      );

      // A case that didn't pass (a skipped one did nothing): the kept dev server, if it served the case,
      // is started again for the next.
      After(({ result }) => {
        caseEnded(result.status === "PASSED" || result.status === "SKIPPED");
      });

      // The kept dev server, and the pages' browser, closed as the worker's run ends.
      AfterAll(async () => {
        await closeDevServer();
        await closePreviewBrowser();
      });
    })
    .define(defineStorybookChecks),
);
