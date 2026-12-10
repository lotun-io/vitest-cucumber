import { describe, expect, test } from "vitest";
import { configurationOf } from "../../plugin/options.ts";
import { compatibilityOf, projectCompatibility } from "../compatibility.ts";

const file = "/project/features/support/world.ts";

/** What `code`'s calls say, each at its line. */
const found = async (code: string) =>
  (await compatibilityOf(code, file)).map(({ at, ...call }) => ({
    line: at.line,
    ...call,
  }));

describe("a support file's defineSupport calls", () => {
  test.for([
    [
      "named",
      `import { defineSupport } from "@lotun/vitest-cucumber";
export const support = defineSupport({
  compatibility: ["@cucumber/cucumber"],
});`,
    ],
    [
      "renamed, type arguments, `as const`",
      `import { defineSupport as define, type Support } from "@lotun/vitest-cucumber";
export const support = define<{ a: 1 }>({ compatibility: ["@cucumber/cucumber"] as const });`,
    ],
    [
      "on a namespace import, a quoted key, a template literal",
      `import * as lotun from "@lotun/vitest-cucumber";
lotun.defineSupport({ "compatibility": [\`@cucumber/cucumber\`] });`,
    ],
  ])("read: %s", async ([, code]) => {
    expect(await found(code)).toEqual([
      { line: 2, libraries: ["@cucumber/cucumber"] },
    ]);
  });

  test("a value that isn't a literal array of strings, options that aren't an object literal: unreadable, as written", async () => {
    expect(
      await found(`import { defineSupport } from "@lotun/vitest-cucumber";
const libraries = ["@cucumber/cucumber"] as const;
defineSupport({ compatibility: libraries });
const options = { compatibility: ["@cucumber/cucumber"] };
defineSupport(options);`),
    ).toEqual([
      { line: 3, unreadable: "libraries" },
      { line: 5, unreadable: "options" },
    ]);
  });

  test.for([
    [
      "no compatibility",
      `import { defineSupport } from "@lotun/vitest-cucumber";
defineSupport({ world: () => ({}) }); // compatibility`,
    ],
    [
      "commented out",
      `import { defineSupport } from "@lotun/vitest-cucumber";
// defineSupport({ compatibility: ["@cucumber/cucumber"] });
defineSupport({ /* compatibility: ["@cucumber/cucumber"] */ world: () => ({}) });`,
    ],
    [
      "another module's defineSupport",
      `import { defineSupport } from "./mine.ts";
defineSupport({ compatibility: ["@cucumber/cucumber"] });`,
    ],
    [
      "a type-only import",
      `import type { defineSupport } from "@lotun/vitest-cucumber";
declare const define: typeof defineSupport;
define({ compatibility: ["@cucumber/cucumber"] });`,
    ],
    [
      "a file that can't be parsed (Vite's import of it is its error)",
      `import { defineSupport } from "@lotun/vitest-cucumber";
defineSupport({ compatibility: [ });`,
    ],
  ])("nothing: %s", async ([, code]) => {
    expect(await found(code)).toEqual([]);
  });
});

describe("the project's compatibility", () => {
  const at = { file, line: 3, column: 1 };

  test("every library named, once", () => {
    expect(
      projectCompatibility([
        { at, libraries: ["@cucumber/cucumber"] },
        { at, libraries: ["@cucumber/cucumber"] },
      ]),
    ).toEqual(["@cucumber/cucumber"]);
    expect(projectCompatibility([])).toEqual([]);
  });

  test("the plugin's error at the call: a value it can't read, a library it doesn't know", () => {
    expect(() =>
      projectCompatibility([{ at, unreadable: "libraries" }]),
    ).toThrow(
      expect.objectContaining({
        message: `[@lotun/vitest-cucumber] defineSupport's compatibility is read before the support code runs, and libraries can't be: write it as a literal (compatibility: ["@cucumber/cucumber"])`,
        stacks: [expect.objectContaining({ file, line: 3, column: 1 })],
      }),
    );
    expect(() =>
      projectCompatibility([{ at, libraries: ["playwright-bdd"] }]),
    ).toThrow(
      `[@lotun/vitest-cucumber] defineSupport's compatibility can't name "playwright-bdd", only "@cucumber/cucumber"`,
    );
  });
});

test("the plugin's `compatibility` option: gone, the plugin's error pointing at defineSupport", () => {
  expect(() =>
    configurationOf({
      import: [],
      compatibility: ["@cucumber/cucumber"],
    } as never),
  ).toThrow(
    `[@lotun/vitest-cucumber] the "compatibility" option is gone: the support code says it in its defineSupport call, defineSupport({ compatibility: ["@cucumber/cucumber"] })`,
  );
});
