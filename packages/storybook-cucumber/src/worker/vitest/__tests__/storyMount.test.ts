// The `mount` a scenario's story test gives its story's meta (`../storyMount.ts`), called as
// Storybook calls it, on a prepared story: what it writes on the context, and each of the story's
// parts run as one of the run's.
import type { HostParts } from "@lotun/vitest-cucumber/internal/worker";
import { afterEach, expect, test } from "vitest";
import { cucumberRun } from "../../feature.ts";
import { storyMount, type StoryMeta } from "../storyMount.ts";

const project = globalThis as { globalProjectAnnotations?: StoryMeta };

afterEach(() => {
  delete project.globalProjectAnnotations;
});

/** What a part runs code of limits of its own by. */
type Untimed = Parameters<Parameters<HostParts["run"]>[1]>[0];

/** A story mounted as Storybook mounts it, what ran of it recorded in order. */
const mounted = ({
  meta,
  usesMount = false,
}: { meta?: StoryMeta; usesMount?: boolean } = {}) => {
  const ran: string[] = [];
  const cancel = new AbortController();
  const run = {
    runAt: () => Promise.resolve(),
    signal: cancel.signal,
    parts: {
      signal: cancel.signal,
      run: async <T>(
        name: string,
        part: (untimed: Untimed) => T | Promise<T>,
      ) => {
        ran.push(`${name}:`);
        return part((code) => code());
      },
    },
  };
  const records =
    (name: string): ((context?: unknown) => Promise<string>) =>
    () => {
      ran.push(name);
      return Promise.resolve(name);
    };
  const story = {
    usesMount,
    applyLoaders: records("its loaders"),
    applyBeforeEach: records("its beforeEach"),
    applyAfterEach: records("its afterEach"),
  };
  const own = new AbortController();
  const context = {
    abortSignal: own.signal,
    canvas: "the canvas",
    renderToCanvas: async () => {
      await records("its render")();
    },
  } as { abortSignal: AbortSignal } & Record<symbol, unknown>;
  const { mount, loading } = storyMount(run, meta);
  const render = mount.call(story, context as never);
  return { ran, cancel, run, story, own, context, loading, render };
};

test("the run and a signal of both, Storybook's and the run's, are on the context", () => {
  for (const aborted of ["cancel", "own"] as const) {
    const story = mounted();
    expect(story.context[cucumberRun]).toBe(story.run);
    expect(story.context.abortSignal.aborted).toBe(false);
    story[aborted].abort();
    expect(story.context.abortSignal.aborted).toBe(true);
  }
});

test("its loaders, `beforeEach`, render and `afterEach` are each a part of the run", async () => {
  const { ran, story, render, loading, context } = mounted();
  expect(ran).toEqual([]);
  expect(await story.applyLoaders(context)).toBe("its loaders");
  await loading;
  await story.applyBeforeEach(context);
  expect(await render()).toBe("the canvas");
  await story.applyAfterEach(context);
  expect(ran).toEqual([
    "Loaders:",
    "its loaders",
    "beforeEach:",
    "its beforeEach",
    "Render:",
    "its render",
    "afterEach:",
    "its afterEach",
  ]);
});

test("a render its play calls is a step's, no part", async () => {
  const { ran, render } = mounted({ usesMount: true });
  await render();
  expect(ran).toEqual(["its render"]);
});

test("the meta's own `mount` renders it, else the project's", async () => {
  const saying = (text: string): StoryMeta => ({
    mount: () => () => Promise.resolve(text),
  });
  project.globalProjectAnnotations = saying("the project's");
  expect(await mounted().render()).toBe("the project's");
  expect(await mounted({ meta: saying("the meta's") }).render()).toBe(
    "the meta's",
  );
});
