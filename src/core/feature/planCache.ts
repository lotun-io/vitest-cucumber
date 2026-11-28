// The cache of what a project's plans are made of (`./plans.ts`, and the plans built on
// them: `../storybook/stories/storybookPlans.ts`): what's read from disk, each kind in a cache of
// its own (`of`; `single` for a kind with one value), a key's value made at the first ask and
// the same from then on; one that fails isn't kept, the next ask makes it again (a read may fail
// once: a file an editor holds as it saves it, a preset).
// - `clear()` has every cache make its values again at their next ask (a Vitest run's start: the
//   disk may have changed).
// - `changed(key, make)` makes a key's value again and says whether it's another, by the cache's
//   own `same`, than the one it was last compared with (a watcher's event: has what was read from
//   this file changed?), or the first one made since: what the plans made then were made from,
//   whatever was made again since (a failure made again: what was made with the failure is out
//   of date too). After `clear()`, the first one made: a run's start makes its modules again
//   from what it reads (the one made before it, if nothing is made since). One that failed is
//   another than one that didn't; one never made hasn't changed (nothing was made from it).
// - `keep(thing)` is for what must outlive `clear()` (what one file's text decides, what a watcher's
//   events are looked up in): `dispose()` empties those too (the plugin's Vitest closed).

/** A project's plan cache. */
export const createPlanCache = () => {
  const caches: { clear(): void; forget(): void }[] = [];
  const kept: { clear(): void }[] = [];

  const clear = () => {
    for (const cache of caches) {
      cache.clear();
    }
  };

  /** A cache of one kind of value, each under its key: two of them are the same if `same` says so. */
  const of = <T>({
    same = Object.is,
  }: { same?: (a: T, b: T) => boolean } = {}) => {
    /**
     * Each key's value (none once cleared, or failed), and what `changed` compares with (`basis`:
     * the value it was last compared with, or the first one made since; `cleared`: the next one
     * made is).
     */
    const entries = new Map<
      string,
      { value?: Promise<T>; basis?: Promise<T>; cleared?: boolean }
    >();
    caches.push({
      clear: () => {
        for (const entry of entries.values()) {
          entry.value = undefined;
          entry.cleared = true;
        }
      },
      forget: () => {
        entries.clear();
      },
    });
    /** Makes `key`'s value, and keeps it until it fails. */
    const put = (key: string, make: () => Promise<T>) => {
      const value = make();
      const entry = entries.get(key) ?? {};
      entry.value = value;
      if (entry.basis === undefined || entry.cleared) {
        entry.basis = value;
        entry.cleared = false;
      }
      entries.set(key, entry);
      // Its error is its askers'; not kept: the next ask makes it again.
      value.catch(() => {
        if (entry.value === value) {
          entry.value = undefined;
        }
      });
      return value;
    };
    /** `key`'s value: made at the first ask (and the first after `clear()`), the same from then on. */
    const valueOf = (key: string, make: () => Promise<T>) =>
      entries.get(key)?.value ?? put(key, make);
    return Object.assign(valueOf, {
      /** Forgets `key` (its file was deleted, or its value is known to be out of date). */
      drop: (key: string) => {
        entries.delete(key);
      },
      /**
       * Makes `key`'s value again, and keeps it: whether it's another than the one it was last
       * compared with, or the first made since (one that failed, then or now, is another; one never
       * made isn't).
       */
      changed: async (key: string, make: () => Promise<T>) => {
        const before = entries.get(key)?.basis;
        const now = put(key, make);
        const entry = entries.get(key);
        if (entry) {
          entry.basis = now;
        }
        if (!before) {
          return false;
        }
        const [was, is] = await Promise.all(
          [before, now].map((made) =>
            made.then(
              (value) => ({ value }),
              () => undefined,
            ),
          ),
        );
        return !(was && is && same(was.value, is.value));
      },
    });
  };

  return {
    of,
    /**
     * A cache of one value (a project has one: its support files' list, their Storybook steps),
     * made by `make`: no key, and nothing to say at each ask.
     */
    single: <T>({
      make,
      same,
    }: {
      make: () => Promise<T>;
      same?: (a: T, b: T) => boolean;
    }) => {
      const cache = of<T>({ same });
      const key = "value";
      /** The value: made at the first ask (and the first after `clear()`), the same from then on. */
      const value = () => cache(key, make);
      return Object.assign(value, {
        /** Makes the value again, and keeps it: whether it's another than the one last made. */
        changed: () => cache.changed(key, make),
      });
    },
    /** Keeps `thing` out of `clear()`: `dispose()` empties it. */
    keep: <T extends { clear(): void }>(thing: T) => {
      kept.push(thing);
      return thing;
    },
    /** Has every cache make its values again at their next ask. */
    clear,
    /** Forgets everything: the caches, and what was kept. */
    dispose: () => {
      for (const cache of caches) {
        cache.forget();
      }
      for (const thing of kept) {
        thing.clear();
      }
    },
  };
};
