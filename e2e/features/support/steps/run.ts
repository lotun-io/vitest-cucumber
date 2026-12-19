// The e2e suite's steps (its feature files generated from the cases: `../../../utils/generate.ts`): a
// case's config and files, Vitest run on them in a mode (`../harness.ts`), then its checks
// (`../../../utils/expect/`, each kind's steps its own).
import { defineSupport } from "@lotun/vitest-cucumber";
import * as configs from "../../../cases/configs.ts";
import { type Config, type Mode, modes } from "../../../utils/cases.ts";
import { defineChecks } from "../../../utils/expect/index.ts";
import { openStoryIn } from "../../../utils/expect/openStory.ts";
import { fileTextOf } from "../../../utils/gherkin.ts";
import { newWorld, type World } from "../../../utils/world.ts";
import { defaultLinksOf } from "../defaultLinks.ts";
import { closeVitest, runVitest, StartFailed } from "../harness.ts";
import {
  caseEnded,
  changeServed,
  closeDevServer,
  IndexFailed,
  serveStorybook,
} from "../storybookDev.ts";
import {
  BuildFailed,
  buildStorybook,
  closePreviewBrowser,
} from "../storybookPreview.ts";
import {
  changeWatched,
  changeWhileRunning,
  closeWatching,
  startChangeWatched,
  startWatching,
} from "../watch.ts";

const support = defineSupport((sb) => sb({ world: newWorld }));
const { Given, When, Before, After, AfterAll } = support;

/** A mode by its name. */
const modeOf = (name: string) => {
  if (!modes.includes(name as Mode)) {
    throw new Error(`no mode "${name}" (${modes.join(", ")})`);
  }
  return name as Mode;
};

Given("the config {string}", (world, name) => {
  const config = (configs as Record<string, Config>)[name];
  if (!config) {
    throw new Error(`no config "${name}" in e2e/cases/configs.ts`);
  }
  world.config = config;
});

// In a Storybook mode, whether the case gets the default links: from its definition, not a step.
// The story a dev server keeps open for it: the one its own checks name.
Before(async (world, { gherkinDocument, pickle }) => {
  world.defaultLinks = await defaultLinksOf(gherkinDocument, pickle);
  world.keptOpen = openStoryIn(pickle.steps);
});

Given("the file {string}:", (world, file, { docString }) => {
  world.files[file] = fileTextOf(docString?.content);
});

Given(
  "the file {string}, added once Vitest is running:",
  (world, file, { docString }) => {
    world.added[file] = fileTextOf(docString?.content);
  },
);

/** Runs Vitest on the World's project: its run, or why Vitest didn't start. */
const run = async (world: World, mode: string, command?: string) => {
  await closeWatching();
  try {
    world.run = await runVitest({
      mode: modeOf(mode),
      config: world.config,
      files: world.files,
      added: world.added,
      defaultLinks: world.defaultLinks,
      ...(command !== undefined && { command }),
    });
  } catch (error) {
    if (!(error instanceof StartFailed)) {
      throw error;
    }
    world.startError = error.message;
  }
};

When("I run Vitest in {word} mode", (world, mode) => run(world, mode));

When("I run {string} in {word} mode", (world, command, mode) =>
  run(world, mode, command),
);

/** Starts Vitest in watch mode on the World's project (`command`: its filters): its first run. */
const watch = async (world: World, mode: string, command?: string) => {
  try {
    world.run = await startWatching({
      mode: modeOf(mode),
      config: world.config,
      files: world.files,
      ...(command !== undefined && { command }),
    });
  } catch (error) {
    if (!(error instanceof StartFailed)) {
      throw error;
    }
    world.startError = error.message;
  }
};

// Watch mode (`watch` cases): Vitest's first run, then each change's.
When("I start Vitest in watch mode in {word} mode", (world, mode) =>
  watch(world, mode),
);

When("I start {string} in watch mode in {word} mode", (world, command, mode) =>
  watch(world, mode, command),
);

/** A watched project's file saved (`text`) or deleted (none): Vitest's run, or the dev server's stories. */
const change = async (world: World, file: string, text: string | undefined) => {
  if (!world.served) {
    world.run = await changeWatched(file, text);
    return;
  }
  world.preview = undefined;
  world.indexError = undefined;
  try {
    world.preview = await changeServed(file, text);
  } catch (error) {
    if (!(error instanceof IndexFailed)) {
      throw error;
    }
    world.indexError = error.answer.text;
  }
};

When("I save the file {string}:", (world, file, { docString }) =>
  change(world, file, fileTextOf(docString?.content)),
);

// An edit during a run: the first save's run running a test, the second save; the run after it.
When(
  "I save the file {string}, its run not waited for:",
  async (_world, file, { docString }) => {
    await startChangeWatched(file, fileTextOf(docString?.content));
  },
);

When(
  "I save the file {string} while that run runs:",
  async (world, file, { docString }) => {
    world.run = await changeWhileRunning(file, fileTextOf(docString?.content));
  },
);

When("I delete the file {string}", (world, file) =>
  change(world, file, undefined),
);

// The `storybook-ui-build` mode: `storybook build`, then each feature story read in the built preview.
When("I build its Storybook", async (world) => {
  try {
    world.preview = await buildStorybook({
      config: world.config,
      files: world.files,
      defaultLinks: world.defaultLinks,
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
When("I start its Storybook dev server", async (world) => {
  world.served = true;
  try {
    world.preview = await serveStorybook({
      config: world.config,
      files: world.files,
      defaultLinks: world.defaultLinks,
      keptOpen: world.keptOpen,
    });
  } catch (error) {
    if (!(error instanceof IndexFailed)) {
      throw error;
    }
    world.indexError = error.answer.text;
  }
});

defineChecks(support);

// A case that didn't pass (a skipped one did nothing): the kept dev server, if it served the case,
// is started again for the next.
After((_world, { result }) => {
  caseEnded(result?.status === "PASSED" || result?.status === "SKIPPED");
});

// The last Vitest open, closed as the worker's run ends.
AfterAll(async () => {
  await closeWatching();
  await closeVitest();
  await closeDevServer();
  await closePreviewBrowser();
});
