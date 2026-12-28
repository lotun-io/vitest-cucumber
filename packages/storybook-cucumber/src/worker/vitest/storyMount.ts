// The `mount` a scenario's story test gives its story's meta. Storybook 11 calls a composed story's
// `mount(context)` once a run, as it makes the story's context, before anything of the story runs, on
// the story it prepared for that run (`this`), its own object: the one way to both from outside (a
// story's own `mount` is dropped, a meta's kept). So it:
// - writes the run on the context (`runKey`, read by `../feature.ts`), and the story's `abortSignal`:
//   Storybook's (which never aborts there) and the run's, aborted by the test's cancel and by a part's
//   timeout, so the story's loaders get it too;
// - times each part of the story, the prepared story's own functions wrapped: its loaders, its
//   `beforeEach` functions, its render (`mount()`, unless its play calls it: a step's then), its
//   `afterEach` functions (the plugin's `worker/vitest/hostParts.ts`);
// - gives back Storybook's own `mount`: the meta's, else the project's, else the default.
// Browser-safe.
import type { HostParts } from "@lotun/vitest-cucumber/internal/worker";
import { runKey } from "../../utils/names.ts";
import type { StoryRun } from "../feature.ts";

/** What a story's context has that's read or written here. */
type MountContext = {
  abortSignal: AbortSignal;
  canvas: unknown;
  renderToCanvas: () => Promise<void>;
} & Record<symbol, unknown>;

/** A context's `mount`: renders the story. */
type Render = (...args: unknown[]) => Promise<unknown>;

/** Storybook's `mount` annotation: a context's `mount`, given the context. */
type Mount = (context: MountContext) => Render;

/** A story's meta, as it's read here. */
export interface StoryMeta {
  mount?: Mount;
}

/** The story Storybook prepared for a run, what's timed of it. */
interface PreparedStory {
  usesMount: boolean;
  applyLoaders: (context: unknown) => Promise<unknown>;
  applyBeforeEach: (context: unknown) => Promise<unknown>;
  applyAfterEach: (context: unknown) => Promise<unknown>;
}

/** Storybook's default `mount` (`prepareStory`'s). */
const defaultMount: Mount = (context) => async () => {
  await context.renderToCanvas();
  return context.canvas;
};

/** The project's annotations (`setProjectAnnotations`), where Storybook keeps them. */
const project = globalThis as { globalProjectAnnotations?: StoryMeta };

/**
 * The `mount` of `meta` for one run of a story's test, `run`; `loading` settles as the story starts
 * its loaders.
 */
export const storyMount = (
  run: StoryRun & { parts: HostParts },
  meta: StoryMeta | undefined,
) => {
  const { parts } = run;
  const { promise: loading, resolve } = Promise.withResolvers<undefined>();
  const mount = function (this: PreparedStory, context: MountContext): Render {
    context[runKey] = run;
    context.abortSignal = AbortSignal.any([context.abortSignal, parts.signal]);
    const { applyLoaders, applyBeforeEach, applyAfterEach } = this;
    this.applyLoaders = (storyContext) => {
      resolve(undefined);
      return parts.run("Loaders", () => applyLoaders(storyContext));
    };
    this.applyBeforeEach = (storyContext) =>
      parts.run("beforeEach", () => applyBeforeEach(storyContext));
    this.applyAfterEach = (storyContext) =>
      parts.run("afterEach", () => applyAfterEach(storyContext));
    const render = (
      meta?.mount ??
      project.globalProjectAnnotations?.mount ??
      defaultMount
    )(context);
    return this.usesMount
      ? render
      : (...args) => parts.run("Render", () => render(...args));
  };
  return { mount, loading };
};
