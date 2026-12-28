import path from "node:path";
import { expect, test, vi } from "vitest";
import { featuresMapId } from "../../../utils/names.ts";
import { slash } from "../../../utils/slash.ts";
import { watchDevServer } from "../devWatch.ts";
import { createMadeStories } from "../madeStories.ts";

/** A dev server as the watcher uses it: its watcher's events, its module graph, the modules it reloaded. */
const fakeServer = (modules: string[], featureModules: string[] = []) => {
  const handlers = new Map<string, (file: string) => unknown>();
  const reloaded: string[] = [];
  const errors: string[] = [];
  const server = {
    watcher: {
      on: (type: string, handler: (file: string) => unknown) => {
        handlers.set(type, handler);
      },
    },
    environments: {
      client: {
        moduleGraph: {
          getModuleById: (id: string) =>
            modules.includes(id) ? { id } : undefined,
          getModulesByFile: (file: string) =>
            featureModules.includes(file) ? [{ id: file }] : [],
        },
        reloadModule: (module: { id: string }) => {
          reloaded.push(module.id);
          return Promise.resolve();
        },
      },
    },
    config: {
      logger: {
        error: (message: string) => {
          errors.push(message);
        },
      },
    },
  };
  return { server, handlers, reloaded, errors };
};

/** A feature's plan as the fake plans make it: its stories module `code` (`undefined`: it failed). */
const planWith = (code: string | undefined) =>
  code === undefined
    ? { error: new Error("broken") }
    : { stories: { code, title: "Cart", titles: {} } };

/**
 * The watcher on a fake server and project: the plans' answers `stale` (the features out of date)
 * and `supportFilesChanged`, the map another at each remake when `mapChanges`, each feature's
 * stories module as `code` makes it (`undefined`: its plan failed), the page's modules
 * `featureModules`, the feature files Storybook doesn't list `unlisted` (linked to nothing).
 */
const watched = ({
  modules = [featuresMapId],
  stale = [] as string[],
  supportFilesChanged = false,
  mapChanges = true,
  code = (() => "module") as (feature: string) => string | undefined,
  featureModules = [] as string[],
  unlisted = [] as string[],
} = {}) => {
  const fake = fakeServer(modules, featureModules);
  let linksChanged: () => void = () => undefined;
  let remade = 0;
  const madeStories = createMadeStories();
  const invalidated: string[] = [];
  watchDevServer({
    server: fake.server as never,
    project: {
      plans: {
        onFileChange: () => Promise.resolve({ supportFilesChanged }),
      },
      storybookPlans: {
        links: { has: (file: string) => !unlisted.includes(file) },
        onFileChange: () => Promise.resolve(stale),
        storybookPlanOf: (feature: string) =>
          Promise.resolve(planWith(code(feature))),
      },
      madeStories,
      featuresMap: {
        changed: () => {
          remade += 1;
          return Promise.resolve(mapChanges);
        },
        load: () => Promise.resolve(""),
      },
      onLinkedFeaturesChanged: (listener: () => void) => {
        linksChanged = listener;
      },
    } as never,
    indexGenerator: () =>
      Promise.resolve({
        invalidate: (importPath: string) => {
          invalidated.push(importPath);
        },
        getIndex: () => Promise.resolve(undefined),
      }),
    servedOf: (plan) => `served ${plan.stories.code}`,
    workingDir: path.resolve("/project"),
  });
  /** The watcher's event `type` for `file`, its work done. */
  const event = async (type: "add" | "change" | "unlink", file: string) => {
    fake.handlers.get(type)?.(file);
    // The handler's work is promises only: done once the timers' turn comes.
    await new Promise((resolve) => setTimeout(resolve, 10));
  };
  return {
    ...fake,
    event,
    linksChanged: () => linksChanged(),
    remade: () => remade,
    madeStories,
    invalidated,
  };
};

/**
 * The watcher on a fake server whose features map's remakes wait to be released (another each
 * time): `releases` one per remake started, `most` at once.
 */
const heldMap = () => {
  const fake = fakeServer([featuresMapId]);
  let linksChanged: () => void = () => undefined;
  const releases: (() => void)[] = [];
  const counts = { remaking: 0, most: 0 };
  watchDevServer({
    server: fake.server as never,
    project: {
      plans: {
        onFileChange: () => Promise.resolve({ supportFilesChanged: false }),
      },
      storybookPlans: {
        links: { has: () => true },
        onFileChange: () => Promise.resolve([]),
      },
      featuresMap: {
        changed: () => {
          counts.remaking += 1;
          counts.most = Math.max(counts.most, counts.remaking);
          return new Promise<boolean>((resolve) => {
            releases.push(() => {
              counts.remaking -= 1;
              resolve(true);
            });
          });
        },
        load: () => Promise.resolve(""),
      },
      onLinkedFeaturesChanged: (listener: () => void) => {
        linksChanged = listener;
      },
    } as never,
    indexGenerator: () => Promise.resolve(undefined),
    servedOf: () => "",
  });
  return { ...fake, releases, counts, linksChanged: () => linksChanged() };
};

test("an event's handler returns its work's promise: settled once its work is, its features map's update included, the links changed meanwhile followed by it (one update)", async () => {
  const held = heldMap();
  let settled = false;
  const work = Promise.resolve(
    held.handlers.get("change")?.(
      path.resolve("/project/features/cart.feature"),
    ),
  ).then(() => {
    settled = true;
  });
  // The links change as the event's work runs (its feature linked again): left to its update.
  held.linksChanged();
  await vi.waitFor(() => {
    expect(held.releases).toHaveLength(1);
  });
  expect(settled).toBe(false);
  held.releases[0]?.();
  await work;
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(held.releases).toHaveLength(1);
  expect(held.counts.most).toBe(1);
  expect(held.reloaded).toEqual([featuresMapId]);
});

test("the features map's updates: one at a time, the asks while one waits joining it (a burst of the links' changes, one update after the running one)", async () => {
  const held = heldMap();
  held.linksChanged();
  await vi.waitFor(() => {
    expect(held.releases).toHaveLength(1);
  });
  // While it runs: three changes, one update waiting.
  held.linksChanged();
  held.linksChanged();
  held.linksChanged();
  held.releases[0]?.();
  await vi.waitFor(() => {
    expect(held.releases).toHaveLength(2);
  });
  held.releases[1]?.();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(held.releases).toHaveLength(2);
  expect(held.counts.most).toBe(1);
  expect(held.reloaded).toEqual([featuresMapId, featuresMapId]);
});

test("the features map: remade after a feature file's event, reloaded when it's another", async () => {
  const watch = watched();
  await watch.event("change", path.resolve("/project/features/cart.feature"));
  expect(watch.remade()).toBe(1);
  expect(watch.reloaded).toContain(featuresMapId);
});

test("the features map: the same as the one last made, nothing reloaded", async () => {
  const watch = watched({ mapChanges: false });
  await watch.event("change", path.resolve("/project/features/cart.feature"));
  expect(watch.remade()).toBe(1);
  expect(watch.reloaded).not.toContain(featuresMapId);
});

test("the features map: remade as the links change (the plans tell it), and after a stories file or the support files make a feature out of date", async () => {
  const links = watched();
  links.linksChanged();
  await vi.waitFor(() => {
    expect(links.reloaded).toContain(featuresMapId);
  });
  const stale = watched({
    stale: [path.resolve("/project/features/cart.feature")],
  });
  await stale.event("change", path.resolve("/project/src/Cart.stories.ts"));
  expect(stale.remade()).toBe(1);
  const support = watched({ supportFilesChanged: true });
  await support.event("add", path.resolve("/project/features/steps.ts"));
  expect(support.remade()).toBe(1);
});

test("the features map: a feature file Storybook doesn't list (linked to nothing) doesn't remake it", async () => {
  const node = slash(path.resolve("/project/node/cart.feature"));
  const watch = watched({ unlisted: [node] });
  await watch.event("change", node);
  expect(watch.remade()).toBe(0);
});

test("the features map: another file's event (nothing out of date) doesn't remake it", async () => {
  const watch = watched();
  await watch.event("change", path.resolve("/project/src/Cart.tsx"));
  expect(watch.remade()).toBe(0);
});

test("the features map: no page has it, nothing reloaded", async () => {
  const watch = watched({ modules: [] });
  await watch.event("change", path.resolve("/project/features/cart.feature"));
  expect(watch.remade()).toBe(1);
  expect(watch.reloaded).toEqual([]);
});

test("a feature out of date: its module reloaded and the index told, each where it's another than last made", async () => {
  const cart = slash(path.resolve("/project/features/cart.feature"));
  const storiesFile = path.resolve("/project/src/Cart.stories.ts");
  const watch = watched({
    stale: [cart],
    code: () => "new",
    featureModules: [cart],
  });
  watch.madeStories.served(cart, "served old");
  watch.madeStories.indexed(cart, planWith("old").stories);
  await watch.event("change", storiesFile);
  expect(watch.reloaded).toContain(cart);
  expect(watch.invalidated).toEqual(["./features/cart.feature"]);
});

test("a feature out of date whose module is the one last made: no reload, the index not told (an open story isn't rendered again)", async () => {
  const cart = slash(path.resolve("/project/features/cart.feature"));
  const watch = watched({
    stale: [cart],
    code: () => "same",
    featureModules: [cart],
  });
  watch.madeStories.served(cart, "served same");
  watch.madeStories.indexed(cart, planWith("same").stories);
  await watch.event("change", path.resolve("/project/src/Cart.stories.ts"));
  expect(watch.reloaded).not.toContain(cart);
  expect(watch.invalidated).toEqual([]);
});

test("a feature out of date: the page and the index compared apart (one may have the new module already)", async () => {
  const cart = slash(path.resolve("/project/features/cart.feature"));
  const watch = watched({
    stale: [cart],
    code: () => "new",
    featureModules: [cart],
  });
  // A page loaded the new module before the event; the index is still the old one's.
  watch.madeStories.served(cart, "served new");
  watch.madeStories.indexed(cart, planWith("old").stories);
  await watch.event("change", path.resolve("/project/src/Cart.stories.ts"));
  expect(watch.reloaded).not.toContain(cart);
  expect(watch.invalidated).toEqual(["./features/cart.feature"]);
});

test("a feature out of date never made, or whose plan fails: reloaded and the index told", async () => {
  const cart = slash(path.resolve("/project/features/cart.feature"));
  const never = watched({ stale: [cart], featureModules: [cart] });
  await never.event("change", path.resolve("/project/src/Cart.stories.ts"));
  expect(never.reloaded).toContain(cart);
  expect(never.invalidated).toEqual(["./features/cart.feature"]);
  const failed = watched({
    stale: [cart],
    code: () => undefined,
    featureModules: [cart],
  });
  failed.madeStories.served(cart, "served old");
  failed.madeStories.indexed(cart, planWith("old").stories);
  await failed.event("change", path.resolve("/project/src/Cart.stories.ts"));
  expect(failed.reloaded).toContain(cart);
  expect(failed.invalidated).toEqual(["./features/cart.feature"]);
});
