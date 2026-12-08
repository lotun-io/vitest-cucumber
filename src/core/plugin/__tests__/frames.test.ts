import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { frameFilterOf, isPluginFile } from "../frames.ts";

/** The folder of the package `name`, with `/`. */
const packageRoot = (name: string) =>
  slash(
    path.dirname(
      createRequire(import.meta.url).resolve(`${name}/package.json`),
    ),
  );
const expressionsRoot = packageRoot("@cucumber/cucumber-expressions");

describe("isPluginFile", () => {
  test("the runtime's and the cucumber packages it runs on", () => {
    expect(
      isPluginFile(
        `${packageRoot("@lotun/cucumber-runtime")}/src/runner/userCode.ts`,
      ),
    ).toBe(true);
    expect(isPluginFile(`${packageRoot("@cucumber/core")}/dist/index.js`)).toBe(
      true,
    );
    expect(isPluginFile(`${expressionsRoot}/src/ParameterType.ts`)).toBe(true);
  });

  test("not cucumber's own package (its code is the user's support code's)", () => {
    expect(
      isPluginFile(`${packageRoot("@cucumber/cucumber")}/lib/index.js`),
    ).toBe(false);
  });

  test("the plugin's own, and the runtime bundled into it (its sources as its source maps name them)", () => {
    expect(isPluginFile(slash(import.meta.filename))).toBe(true);
    const ownRoot = slash(path.resolve(import.meta.dirname, "../../../.."));
    expect(
      isPluginFile(
        `${ownRoot}/packages/cucumber-runtime/src/runner/userCode.ts`,
      ),
    ).toBe(true);
  });

  test("not a package beside one of them (its name a prefix), nor the user's", () => {
    expect(isPluginFile(`${expressionsRoot}-more/dist/index.js`)).toBe(false);
    expect(isPluginFile("/project/features/steps.ts")).toBe(false);
  });
});

describe("frameFilterOf (each error's frames, in order, as Vitest asks)", () => {
  const user = (file: string) => ({ file, line: 1, column: 1, method: "" });
  const internal = user(
    slash(createRequire(import.meta.url).resolve("@cucumber/core")),
  );

  /** The frames `filter` keeps of one error's `frames`. */
  const kept = (
    filter: ReturnType<typeof frameFilterOf>,
    frames: ReturnType<typeof user>[],
  ) => {
    const error = { message: "an error" };
    return frames.filter((frame) => filter(error as never, frame));
  };

  test("the user's frames, cut at the first internal one", () => {
    const filter = frameFilterOf({ backtrace: false });
    expect(
      kept(filter, [
        user("/p/steps.ts"),
        user("/p/helper.ts"),
        internal,
        user("/p/later.ts"),
      ]),
    ).toEqual([user("/p/steps.ts"), user("/p/helper.ts")]);
  });

  test("a feature file's frame first (a step's line) kept, one below the first cut (the feature module's code)", () => {
    const filter = frameFilterOf({ backtrace: false });
    expect(
      kept(filter, [
        user("/p/features/a.feature"),
        user("/p/steps.ts"),
        user("/p/features/a.feature"),
        user("/p/later.ts"),
      ]),
    ).toEqual([user("/p/features/a.feature"), user("/p/steps.ts")]);
    expect(
      kept(filter, [user("/p/support.ts"), user("/p/features/b.feature.md")]),
    ).toEqual([user("/p/support.ts")]);
  });

  test("an error whose first frame is internal (the runtime's timeout): kept whole", () => {
    const filter = frameFilterOf({ backtrace: false });
    expect(kept(filter, [internal, user("/p/steps.ts")])).toEqual([
      internal,
      user("/p/steps.ts"),
    ]);
  });

  test("each error its own: one cut doesn't cut the next", () => {
    const filter = frameFilterOf({ backtrace: false });
    kept(filter, [user("/p/a.ts"), internal]);
    expect(kept(filter, [user("/p/b.ts"), user("/p/c.ts")])).toHaveLength(2);
  });

  test("`backtrace`: every frame", () => {
    const filter = frameFilterOf({ backtrace: true });
    expect(
      kept(filter, [user("/p/a.ts"), internal, user("/p/b.ts")]),
    ).toHaveLength(3);
  });

  test("the user's `onStackTrace` first: its `false` leaves a frame out, ours then applies", () => {
    const filter = frameFilterOf({
      onStackTrace: (_error, { file }) => !file.endsWith("/helper.ts"),
      backtrace: false,
    });
    expect(
      kept(filter, [
        user("/p/steps.ts"),
        user("/p/helper.ts"),
        user("/p/more.ts"),
        internal,
      ]),
    ).toEqual([user("/p/steps.ts"), user("/p/more.ts")]);
  });

  test("the user's `onStackTrace` with `backtrace`: only theirs applies", () => {
    const filter = frameFilterOf({
      onStackTrace: (_error, { file }) => !file.endsWith("/helper.ts"),
      backtrace: true,
    });
    expect(kept(filter, [user("/p/helper.ts"), internal])).toEqual([internal]);
  });

  test("`ignored`: a library's frames left out wherever they are, `backtrace` or not, before the user's `onStackTrace`; the cut starts after them", () => {
    const library = user("/p/node_modules/lib/dist/index.js");
    const asked: string[] = [];
    const filter = frameFilterOf({
      onStackTrace: (_error, { file }) => {
        asked.push(file);
      },
      backtrace: false,
      ignored: [/[\\/]lib[\\/]dist[\\/]/],
    });
    expect(
      kept(filter, [library, user("/p/steps.ts"), library, internal]),
    ).toEqual([user("/p/steps.ts")]);
    expect(asked).toEqual(["/p/steps.ts", internal.file]);
    const full = frameFilterOf({
      backtrace: true,
      ignored: [/[\\/]lib[\\/]dist[\\/]/],
    });
    expect(kept(full, [library, user("/p/steps.ts"), internal])).toEqual([
      user("/p/steps.ts"),
      internal,
    ]);
  });
});
