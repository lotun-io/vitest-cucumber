// The Worlds of the e2e steps' extensions (`../features/support/extensions/`), and their functions'
// types (each check's steps, `../utils/expect/`, are defined on one). Types only.
import type { Support } from "@lotun/vitest-cucumber";
import type { Config } from "./cases.ts";
import type { PreviewRun, Run, StoryRunResult } from "./results.ts";

/** The project a case runs on. */
export interface ProjectWorld {
  /** The case's named config (none: the base one). */
  config: Config | undefined;
  /** The project's files, by path from its root. */
  files: Record<string, string>;
  /** Files written once its Vitest is running. */
  added: Record<string, string>;
  /** In a Storybook mode: its features without Storybook steps run on the empty stories' meta. */
  defaultLinks: boolean;
}

/** Vitest run on the project. */
export interface VitestWorld {
  project: ProjectWorld;
  /** The run, once it ran. */
  run: Run | undefined;
  /** Why Vitest didn't start (`StartFailed`'s message), if it didn't. */
  startError: string | undefined;
}

/** Storybook's UI on the project. */
export interface StorybookWorld {
  project: ProjectWorld;
  /** A watched project's run; the tests of a run from Storybook's UI. */
  vitest: VitestWorld;
  /** The preview built or served, and read, once it was. */
  preview: PreviewRun | undefined;
  /** What `storybook build` printed as it failed, if it did. */
  buildError: string | undefined;
  /** What `storybook dev`'s index answered as it failed, if it did. */
  indexError: string | undefined;
  /** Each story's result in Storybook, of a run from its UI, once it ran (its tests: `vitest.run`). */
  storyResults: Map<string, StoryRunResult> | undefined;
  /** Whether the project is served by `storybook dev` (a change saved goes to it, not to Vitest). */
  served: boolean;
  /** The story its checks read in a page kept open (`../utils/expect/openStory.ts`), if any: its id. */
  keptOpen: string | undefined;
}

/** What the checks of Vitest's runs are defined on. */
export type VitestSupport = Support<unknown, VitestWorld>;

/** What the checks of Storybook's UI are defined on. */
export type StorybookSupport = Support<unknown, StorybookWorld>;
