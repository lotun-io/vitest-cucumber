import path from "node:path";
import { expect, test, vi } from "vitest";
import { importPathOf, watchDevServer } from "../devWatch.ts";
import { featuresMapId } from "../featuresModule.ts";

test("a feature's import path is Storybook's: from its working folder, `./` before it but a `..` one's", () => {
  const workingDir = path.resolve("/project");
  expect(
    importPathOf(path.join(workingDir, "features/cart.feature"), workingDir),
  ).toBe("./features/cart.feature");
  expect(
    importPathOf(path.resolve("/shared/features/cart.feature"), workingDir),
  ).toBe("../shared/features/cart.feature");
  // A folder named `..x` is the working folder's own.
  expect(
    importPathOf(path.join(workingDir, "..x/cart.feature"), workingDir),
  ).toBe("./..x/cart.feature");
});

/** A dev server as the watcher uses it: its watcher's events, its module graph, the modules it reloaded. */
const fakeServer = (modules: string[]) => {
  const handlers = new Map<string, (file: string) => void>();
  const reloaded: string[] = [];
  const errors: string[] = [];
  const server = {
    watcher: {
      on: (type: string, handler: (file: string) => void) => {
        handlers.set(type, handler);
      },
    },
    environments: {
      client: {
        moduleGraph: {
          getModuleById: (id: string) =>
            modules.includes(id) ? { id } : undefined,
          getModulesByFile: () => [],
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

/**
 * The watcher on a fake server and project: the plans' answers `stale` (the features out of date)
 * and `supportFilesChanged`, the map another at each remake when `mapChanges`.
 */
const watched = ({
  modules = [featuresMapId],
  stale = [] as string[],
  supportFilesChanged = false,
  mapChanges = true,
} = {}) => {
  const fake = fakeServer(modules);
  let linksChanged: () => void = () => undefined;
  let remade = 0;
  watchDevServer({
    server: fake.server as never,
    project: {
      plans: {
        onFileChange: () => Promise.resolve({ supportFilesChanged }),
      },
      storybookPlans: { onFileChange: () => Promise.resolve(stale) },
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
    indexGenerator: () => Promise.resolve(undefined),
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
  };
};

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
