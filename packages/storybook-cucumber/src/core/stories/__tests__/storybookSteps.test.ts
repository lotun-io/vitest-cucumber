import { describe, expect, test } from "vitest";
import { scanSupportCode, storybookStepsOf } from "../storybookSteps.ts";
import { asLines } from "./located.ts";

/** A support file with the Storybook steps, as the docs show them. */
const stories = [
  `import { Given } from "@cucumber/cucumber";`,
  `Given("the {storybook:story} story", (_story: string) => {});`,
  `Given('the unmounted {storybook:storyUnmounted} story', (_story: string) => {});`,
  "Given(`the stories of {storybook:storiesFile}`, (_file: string) => {});",
  `Given("I click {string}", () => {});`,
].join("\n");

const stepsOf = (...files: [code: string, file: string][]) =>
  storybookStepsOf(files.map(([code, file]) => scanSupportCode(code, file)));

/** The errors of `files`' Storybook steps, their places as lines from `/p`. */
const errorsOf = (...files: [code: string, file: string][]) =>
  stepsOf(...files).errors.map(asLines("/p"));

/** A scan's expressions, each at its line (`file:line`). */
const scannedLines = (code: string, file: string) =>
  scanSupportCode(code, file).map(({ at, ...found }) => ({
    at: `${at.file}:${String(at.line)}`,
    ...found,
  }));

/** The links a step's `text` matches, each at its definition's line (`file:line`). */
const linkLines = (steps: ReturnType<typeof stepsOf>, text: string) =>
  steps.match(text).map(({ place: { position }, ...link }) => ({
    at: `${position.file}:${String(position.line)}`,
    ...link,
  }));

describe("Storybook steps, from the support code", () => {
  test("a Storybook step: its story; unmounted with its own type; a stories file step: its path", () => {
    const steps = stepsOf([stories, "/p/steps/stories.ts"]);
    expect(steps.errors).toEqual([]);
    // Its place: the definition, what it is, at its name's position.
    expect(steps.match('the "Primary" story')).toEqual([
      {
        place: {
          what: 'Given("the {storybook:story} story")',
          position: { file: "/p/steps/stories.ts", line: 2, column: 1 },
        },
        exportName: "Primary",
        unmounted: false,
      },
    ]);
    expect(linkLines(steps, 'the unmounted "Primary" story')).toEqual([
      { at: "/p/steps/stories.ts:3", exportName: "Primary", unmounted: true },
    ]);
    expect(linkLines(steps, 'the stories of "src/Button.stories.ts"')).toEqual([
      {
        at: "/p/steps/stories.ts:4",
        storiesFile: "src/Button.stories.ts",
        unmounted: false,
      },
    ]);
  });

  test("any other step: none", () => {
    const { match } = stepsOf([stories, "/p/steps/stories.ts"]);
    expect(match('I click "OK"')).toEqual([]);
    expect(match("the Primary button story")).toEqual([]);
  });

  test("any wording, in any language, with cucumber's built-in parameter types", () => {
    const code = [
      `Given("die nicht gemountete {storybook:storyUnmounted} Story", (story) => {});`,
      `When("the {storybook:story} story, at {int} px", (story, width) => {});`,
      `Given("an \\"escaped\\" {storybook:story} story", (story) => {});`,
    ].join("\n");
    const { match, errors } = stepsOf([code, "/p/steps.js"]);
    expect(errors).toEqual([]);
    expect(match('die nicht gemountete "Primary" Story')).toMatchObject([
      { exportName: "Primary", unmounted: true },
    ]);
    expect(match('the "Primary" story, at 320 px')).toMatchObject([
      { exportName: "Primary", unmounted: false },
    ]);
    expect(match("an \"escaped\" 'Primary' story")).toMatchObject([
      { exportName: "Primary" },
    ]);
  });

  test("a placeholder after other parameters: its own value, not the first parameter's", () => {
    const code = [
      `Given("at {int} px, the {storybook:story} story", (width, story) => {});`,
      `Given("{word} and {int}: the stories of {storybook:storiesFile}", () => {});`,
    ].join("\n");
    const steps = stepsOf([code, "/p/steps.js"]);
    expect(steps.errors).toEqual([]);
    expect(linkLines(steps, 'at 320 px, the "Primary" story')).toEqual([
      { at: "/p/steps.js:1", exportName: "Primary", unmounted: false },
    ]);
    expect(
      linkLines(steps, 'mobile and 2: the stories of "src/a.stories.ts"'),
    ).toEqual([
      {
        at: "/p/steps.js:2",
        storiesFile: "src/a.stories.ts",
        unmounted: false,
      },
    ]);
  });

  test("a step two Storybook steps match: both (ambiguous)", () => {
    const { match } = stepsOf([
      [
        `Given("the {storybook:story} story", (story) => {});`,
        `Given("the {storybook:story} story", (story) => {});`,
      ].join("\n"),
      "/p/steps.ts",
    ]);
    expect(match('the "Primary" story')).toHaveLength(2);
  });

  test("the errors: another parameter type in a Storybook step, an expression that can't be read", () => {
    const files: [string, string] = [
      [
        `Given("the {color} {storybook:story} story", (color, story) => {});`,
        "Given(`the ${word} {storybook:story} story`, (story) => {});",
      ].join("\n"),
      "/p/steps.ts",
    ];
    const { match } = stepsOf(files);
    expect(errorsOf(files)).toEqual([
      {
        message: `the Storybook step "the {color} {storybook:story} story" uses {color}, a Storybook step can only use cucumber's built-in parameter types beside its placeholder ({string}, {int}, {word}, …)`,
        at: ["steps.ts:1"],
      },
      {
        message:
          "the Storybook step `the ${word} {storybook:story} story` can't be read, write its expression as a plain string",
        at: ["steps.ts:2"],
      },
    ]);
    expect(match('the red "Primary" story')).toEqual([]);
  });

  test("an expression cucumber refuses: an error worded as the runtime's at its definition, cucumber's error its cause", () => {
    const { errors } = stepsOf([
      [
        `Given("the extra ({storybook:story}) story", () => {});`,
        `import { When as Act } from "@cucumber/cucumber";`,
        `Act("the other ({storybook:story}) story", () => {});`,
      ].join("\n"),
      "/p/steps.ts",
    ]);
    expect(errors).toMatchObject([
      {
        message: "Given can't be defined",
        at: { file: "/p/steps.ts", line: 1, column: 1 },
        cause: {
          message: expect.stringContaining(
            "An optional may not contain a parameter type.",
          ),
        },
      },
      // Under another name: the method it is.
      {
        message: "When can't be defined",
        at: { file: "/p/steps.ts", line: 3, column: 1 },
        cause: {
          message: expect.stringContaining(
            "An optional may not contain a parameter type.",
          ),
        },
      },
    ]);
    // Cucumber's error quoting the expression as written, without its frames: the place is the
    // definition's.
    expect(
      errors.map((error) => "cause" in error && (error.cause as Error).message),
    ).toEqual([
      expect.stringContaining("the extra ({storybook:story}) story\n"),
      expect.stringContaining("the other ({storybook:story}) story\n"),
    ]);
    for (const error of errors) {
      expect("cause" in error && (error.cause as Error).stack).toBe("");
    }
  });

  test("more than one of the plugin's placeholders in a Storybook step: an error", () => {
    const files: [string, string] = [
      [
        `Given("the {storybook:story} story of {storybook:storiesFile}", (story, file) => {});`,
        `Given("the {storybook:story} next to {storybook:story}", (a, b) => {});`,
      ].join("\n"),
      "/p/steps.ts",
    ];
    const { match } = stepsOf(files);
    expect(errorsOf(files)).toEqual([
      {
        message: `the Storybook step "the {storybook:story} story of {storybook:storiesFile}" has 2 placeholders ({storybook:story}, {storybook:storiesFile}), keep one`,
        at: ["steps.ts:1"],
      },
      {
        message: `the Storybook step "the {storybook:story} next to {storybook:story}" has 2 placeholders ({storybook:story}, {storybook:story}), keep one`,
        at: ["steps.ts:2"],
      },
    ]);
    expect(match('the "Primary" story of "src/a.stories.ts"')).toEqual([]);
  });

  test("only a step definition's expression: its string on the next line too, another string not", () => {
    const code = [
      `// Not a step: "the {storybook:story} story"`,
      `const text = "the {storybook:story} story";`,
      "cucumber.Given(",
      `  "the {storybook:story} story",`,
      "  (story) => {},",
      ");",
    ].join("\n");
    expect(scannedLines(code, "/p/steps.ts")).toEqual([
      {
        at: "/p/steps.ts:3",
        method: "Given",
        source: "the {storybook:story} story",
      },
    ]);
    // Its column: the method's name.
    expect(scanSupportCode(code, "/p/steps.ts")[0]?.at).toEqual({
      file: "/p/steps.ts",
      line: 3,
      column: 10,
    });
  });

  test("a step definition with TypeScript's type arguments: found as any other", () => {
    const code = [
      `Given<StoryWorld>("the {storybook:story} story", (_story: string) => {});`,
      `When <Ctx<StoryWorld>> ("the unmounted {storybook:storyUnmounted} story", () => {});`,
      "Then<StoryWorld>(",
      `  "the stories of {storybook:storiesFile}",`,
      "  () => {},",
      ");",
    ].join("\n");
    expect(scannedLines(code, "/p/steps.ts")).toEqual([
      {
        at: "/p/steps.ts:1",
        method: "Given",
        source: "the {storybook:story} story",
      },
      {
        at: "/p/steps.ts:2",
        method: "When",
        source: "the unmounted {storybook:storyUnmounted} story",
      },
      {
        at: "/p/steps.ts:3",
        method: "Then",
        source: "the stories of {storybook:storiesFile}",
      },
    ]);
  });

  test("a Storybook step in a comment, an old copy: none (cucumber defines no step there), the others' lines as they are", () => {
    const code = [
      `// Given("the {storybook:story} story", (_story: string) => {});`,
      `/*`,
      `Given("the {storybook:story} story", () => {});`,
      `*/`,
      `Given("the {storybook:story} story", (_story: string) => {});`,
    ].join("\n");
    expect(scannedLines(code, "/p/steps.ts")).toEqual([
      {
        at: "/p/steps.ts:5",
        method: "Given",
        source: "the {storybook:story} story",
      },
    ]);
    // One step: a story step matches it alone, not ambiguous.
    const { match, errors } = stepsOf([code, "/p/steps.ts"]);
    expect(errors).toEqual([]);
    expect(match('the "Primary" story')).toHaveLength(1);
  });

  describe("code that isn't a step definition's, before one: the step found, at its line", () => {
    const step = `Given("the {storybook:story} story", () => {});`;
    /** The lines of the Storybook steps found in `code` (support file `file`). */
    const linesOf = (code: string, file = "/p/steps.ts") =>
      scanSupportCode(code, file).map(({ at }) => String(at.line));

    test.each([
      ["a // in a string", `const url = "https://x.org/a"; // c`],
      ["a // in a regular expression", String.raw`const re = /a\/\/b/; // c`],
      [
        "a /* in a regular expression's class",
        String.raw`const re = /[/*]/; // c`,
      ],
      ["a division, then a comment", `const half = count / 2; // c /`],
      [
        "TypeScript's non-null assertion, then a division",
        `const half = count! / 2; // c`,
      ],
      ["TypeScript's as, then a division", `const r = (n as number) / 2; // c`],
      [
        "a generic call, then a regular expression",
        String.raw`const ok = test<string>(x) && /a\/b/.test(y); // c`,
      ],
      ["TypeScript's <Type>value", `const w = <StoryWorld>world; // c`],
      ["a template with ${} and a //", "const t = `a ${b} // ${`c`}`; // c"],
    ])("%s", (_name, before) => {
      expect(linesOf(`${before}\n${step}`)).toEqual(["2"]);
    });

    test.each([
      ["a generic arrow function", `const id = <T,>(x: T) => x; // c`],
      [
        "a generic arrow function with extends",
        `const id = <T extends unknown>(x: T) => x; // c`,
      ],
      [
        "a JSX element with a // in it",
        `const el = <Button label="a//b">x // y</Button>; // c`,
      ],
      ["JSX text with an apostrophe", `const el = <p>Don't click</p>;`],
      ["JSX text with /*", `const el = <p>a /* b</p>;`],
      ["JSX text with a backtick", "const el = <p>a ` b</p>;"],
      ["a JSX comment, a step in it", `const el = <p>{/* ${step} */}</p>;`],
    ])("a .tsx file: %s", (_name, before) => {
      expect(linesOf(`${before}\n${step}`, "/p/steps.tsx")).toEqual(["2"]);
    });

    test("text that isn't ASCII before it: its line all the same", () => {
      expect(linesOf(`const s = "čšž 😀";\n// 😀 ${step}\n${step}`)).toEqual([
        "3",
      ]);
    });
  });

  test("a template literal: over several lines too; with ${} it can't be read, its whole text", () => {
    expect(
      scannedLines(
        "Given(\n  `the\n{storybook:story} story`,\n  () => {},\n);",
        "/p/a.ts",
      ),
    ).toEqual([
      {
        at: "/p/a.ts:1",
        method: "Given",
        source: "the\n{storybook:story} story",
      },
    ]);
    expect(
      scannedLines("Given(`the {storybook:story} ${x}`, () => {});", "/p/a.ts"),
    ).toEqual([
      {
        at: "/p/a.ts:1",
        method: "Given",
        unreadable: "`the {storybook:story} ${x}`",
      },
    ]);
  });

  test("a definition under the name the file gives it: imported or destructured, from any module", () => {
    const code = [
      `import { Given as Step, "When" as Act } from "@cucumber/cucumber";`,
      `import { Then as Outcome } from "./world";`,
      `const { defineStep: define = () => {} } = require("@cucumber/cucumber");`,
      `Step("the {storybook:story} story", () => {});`,
      `Act("the unmounted {storybook:storyUnmounted} story", () => {});`,
      `define("the stories of {storybook:storiesFile}", () => {});`,
      `Outcome("the {storybook:story} outcome", () => {});`,
      `import { Before as Hook } from "@cucumber/cucumber";`,
      `Hook("the {storybook:story} hook", () => {});`,
      `other("the {storybook:story} story", () => {});`,
    ].join("\n");
    expect(scannedLines(code, "/p/steps.ts")).toEqual([
      // Each by the method it names: the runtime's error names it so.
      {
        at: "/p/steps.ts:4",
        method: "Given",
        source: "the {storybook:story} story",
      },
      {
        at: "/p/steps.ts:5",
        method: "When",
        source: "the unmounted {storybook:storyUnmounted} story",
      },
      {
        at: "/p/steps.ts:6",
        method: "defineStep",
        source: "the stories of {storybook:storiesFile}",
      },
      {
        at: "/p/steps.ts:7",
        method: "Then",
        source: "the {storybook:story} outcome",
      },
    ]);
  });

  test("a definition of `defineSupport()`'s chain: in `.extend()`'s steps, its parameter destructured; on the support; in an extension's steps typed; the chain's own calls none", () => {
    const code = [
      `export const support = defineSupport()`,
      `  .context(({ parameters }) => ({ a: (parameters as { a: string }).a }))`,
      `  .world((context) => ({ context }))`,
      `  .extend(cartExtension)`,
      `  .extend({`,
      `    parameterTypes: { color: { regexp: /red/, transformer: (_world, text) => text } },`,
      `    steps: ({ Given, When: Act }) => {`,
      `      Given("the {storybook:story} story", () => {});`,
      `      Act("the unmounted {storybook:storyUnmounted} story", () => {});`,
      `    },`,
      `  });`,
      `support.Given("the stories of {storybook:storiesFile}", () => {});`,
      `support.world("the {storybook:story} world");`,
      `export const cartExtension = {`,
      `  steps: ({ Then }: Support<{ world: World }>) => {`,
      `    Then<World>("the {storybook:story} outcome", () => {});`,
      `  },`,
      `};`,
    ].join("\n");
    expect(scannedLines(code, "/p/world.ts")).toEqual([
      {
        at: "/p/world.ts:8",
        method: "Given",
        source: "the {storybook:story} story",
      },
      {
        at: "/p/world.ts:9",
        method: "When",
        source: "the unmounted {storybook:storyUnmounted} story",
      },
      {
        at: "/p/world.ts:12",
        method: "Given",
        source: "the stories of {storybook:storiesFile}",
      },
      {
        at: "/p/world.ts:16",
        method: "Then",
        source: "the {storybook:story} outcome",
      },
    ]);
  });

  test("an escaped brace is text, as cucumber reads it: no placeholder, no parameter type", () => {
    const code = [
      String.raw`Given("the \\{storybook:story} story", () => {});`,
      String.raw`Given("the {storybook:story} story, \\{color}", () => {});`,
    ].join("\n");
    expect(scannedLines(code, "/p/steps.ts")).toEqual([
      {
        at: "/p/steps.ts:2",
        method: "Given",
        source: String.raw`the {storybook:story} story, \{color}`,
      },
    ]);
    expect(stepsOf([code, "/p/steps.ts"]).errors).toEqual([]);
  });

  test("a support file without Storybook steps: nothing", () => {
    expect(
      scanSupportCode(`Given("I click {string}", () => {});`, "/p/a.ts"),
    ).toEqual([]);
  });

  test("a support file that can't be parsed: its first error, at its line, the features' error", () => {
    const step = `Given("the {storybook:story} story", () => {});`;
    for (const [code, line, message] of [
      [
        `${step}\n/* never closed\n${step}`,
        2,
        "Unterminated multiline comment",
      ],
      [`${step}\nconst s = "never closed\n${step}`, 2, "Unterminated string"],
      [
        "this isn't JavaScript {",
        1,
        "Expected a semicolon or an implicit semicolon after a statement, but found none",
      ],
    ] as const) {
      const [found] = scanSupportCode(code, "/p/a.ts");
      if (!found || !("unparsable" in found)) {
        throw new Error(`parsed: ${code}`);
      }
      expect(found.at, code).toMatchObject({ file: "/p/a.ts", line });
      expect(found.unparsable, code).toContain(message);
      expect(errorsOf([code, "/p/a.ts"]), code).toEqual([
        {
          message: `the support file can't be parsed (${found.unparsable})`,
          at: [`a.ts:${String(line)}`],
        },
      ]);
    }
  });
});
