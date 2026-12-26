// Vitest run on the case's project (`./project.ts`) in a mode (`../harness.ts`), or watching it
// (`../watch.ts`), and the checks of what it ran (`../../../utils/expect/`).
import { createExtension } from "@lotun/vitest-cucumber";
import type { Mode } from "../../../types/cases.ts";
import type { VitestWorld } from "../../../types/worlds.ts";
import { modes } from "../../../utils/cases.ts";
import { defineVitestChecks } from "../../../utils/expect/index.ts";
import { fileTextOf } from "../../../utils/gherkin.ts";
import { closeVitest, runVitest, StartFailed } from "../harness.ts";
import {
  changeWhileRunning,
  closeWatching,
  startChangeWatched,
  startWatching,
} from "../watch.ts";
import { project } from "./project.ts";

/** A mode by its name. */
const modeOf = (name: string) => {
  if (!modes.includes(name as Mode)) {
    throw new Error(`no mode "${name}" (${modes.join(", ")})`);
  }
  return name as Mode;
};

/** Runs Vitest on the World's project: its run, or why Vitest didn't start. */
const run = async (world: VitestWorld, mode: string, command?: string) => {
  await closeWatching();
  try {
    world.run = await runVitest({
      mode: modeOf(mode),
      config: world.project.config,
      files: world.project.files,
      added: world.project.added,
      defaultLinks: world.project.defaultLinks,
      ...(command !== undefined && { command }),
    });
  } catch (error) {
    if (!(error instanceof StartFailed)) {
      throw error;
    }
    world.startError = error.message;
  }
};

/** Starts Vitest in watch mode on the World's project (`command`: its filters): its first run. */
const watch = async (world: VitestWorld, mode: string, command?: string) => {
  try {
    world.run = await startWatching({
      mode: modeOf(mode),
      config: world.project.config,
      files: world.project.files,
      ...(command !== undefined && { command }),
    });
  } catch (error) {
    if (!(error instanceof StartFailed)) {
      throw error;
    }
    world.startError = error.message;
  }
};

export const vitest = createExtension((eb) =>
  eb
    .extend({ project })
    .world(({ extensions }): VitestWorld => ({
      project: extensions.project,
      run: undefined,
      startError: undefined,
    }))
    .define(({ When, AfterAll }) => {
      When("I run Vitest in {word} mode", ({ world }, mode) =>
        run(world, mode),
      );

      When("I run {string} in {word} mode", ({ world }, command, mode) =>
        run(world, mode, command),
      );

      // Watch mode (`watch` cases): Vitest's first run, then each change's.
      When("I start Vitest in watch mode in {word} mode", ({ world }, mode) =>
        watch(world, mode),
      );

      When(
        "I start {string} in watch mode in {word} mode",
        ({ world }, command, mode) => watch(world, mode, command),
      );

      // An edit during a run: the first save's run running a test, the second save; the run after it.
      When(
        "I save the file {string}, its run not waited for:",
        async ({ docString }, file) => {
          await startChangeWatched(file, fileTextOf(docString?.content));
        },
      );

      When(
        "I save the file {string} while that run runs:",
        async ({ world, docString }, file) => {
          world.run = await changeWhileRunning(
            file,
            fileTextOf(docString?.content),
          );
        },
      );

      // The last Vitest open, closed as the worker's run ends.
      AfterAll(async () => {
        await closeWatching();
        await closeVitest();
      });
    })
    .define(defineVitestChecks),
);
