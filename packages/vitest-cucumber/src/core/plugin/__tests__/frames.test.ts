import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { frameFilterOf, isPluginFile } from "../frames.ts";

/** The folder of the package `name` as the module `from` resolves it, with `/`. */
const packageRoot = (name: string, from: string = import.meta.url) =>
  slash(path.dirname(createRequire(from).resolve(`${name}/package.json`)));
const runtimeRoot = packageRoot("@lotun/cucumber-runtime");
/** A package of the runtime's own (the plugin has no `@cucumber/core`). */
const runtimePackageRoot = (name: string) =>
  packageRoot(name, `${runtimeRoot}/package.json`);
const coreRoot = runtimePackageRoot("@cucumber/core");
const expressionsRoot = runtimePackageRoot("@cucumber/cucumber-expressions");

describe("isPluginFile", () => {
  test("the runtime's and the cucumber packages it runs on", () => {
    expect(isPluginFile(`${runtimeRoot}/src/runner/code/userCode.ts`)).toBe(
      true,
    );
    expect(isPluginFile(`${runtimeRoot}/dist/runner/code/userCode.mjs`)).toBe(
      true,
    );
    expect(isPluginFile(`${coreRoot}/dist/index.js`)).toBe(true);
    expect(isPluginFile(`${expressionsRoot}/src/ParameterType.ts`)).toBe(true);
  });

  test("not cucumber's own package (its code is the user's support code's)", () => {
    expect(
      isPluginFile(`${packageRoot("@cucumber/cucumber")}/lib/index.js`),
    ).toBe(false);
  });

  test("the plugin's own (`src/`, `dist/`), not another folder of its package", () => {
    expect(isPluginFile(slash(import.meta.filename))).toBe(true);
    const ownRoot = slash(path.resolve(import.meta.dirname, "../../../.."));
    expect(isPluginFile(`${ownRoot}/dist/index.mjs`)).toBe(true);
    expect(isPluginFile(`${ownRoot}/features/support/steps.ts`)).toBe(false);
  });

  test("not a package beside one of them (its name a prefix), nor the user's", () => {
    expect(isPluginFile(`${expressionsRoot}-more/dist/index.js`)).toBe(false);
    expect(isPluginFile("/project/features/steps.ts")).toBe(false);
  });
});

describe("frameFilterOf (each error's frames, in order, as Vitest asks)", () => {
  const user = (file: string) => ({ file, line: 1, column: 1, method: "" });
  const internal = user(`${coreRoot}/dist/index.js`);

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
});
