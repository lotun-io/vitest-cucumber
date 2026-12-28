import {
  type Hook,
  HookType,
  type PickleStep,
  type StepDefinition,
  StepDefinitionPatternType,
  type TestStep,
  TestStepResultStatus,
} from "@cucumber/messages";
import { expect, test } from "vitest";
import {
  extractReportableMessage,
  formatAmbiguousStep,
  formatError,
  formatForStatus,
  formatHookTitle,
  formatPickleStepArgument,
  formatSourceReference,
  formatStatusName,
  formatStepTitle,
  formatUndefinedParameterType,
  indent,
  join,
} from "../formatting.ts";
import type { Styler } from "../style.ts";
import { CUCUMBER_THEME } from "../theme.ts";

/** A styler that shows each style as a tag around its text. */
const tagged: Styler = (text, style) =>
  style ? `<${[style].flat().join("+")}>${text}</>` : text;

/** A styler that writes none. */
const plain: Styler = (text) => text;

const duration = { seconds: 0, nanos: 0 };

const pickleStep = (text: string): PickleStep => ({
  id: "step",
  astNodeIds: [],
  text,
});

/** A test step whose definitions matched `matches`: each one's groups (a value and where it starts). */
const testStep = (
  ...matches: { value?: string; start?: number }[][]
): TestStep => ({
  id: "test-step",
  stepMatchArgumentsLists: matches.map((groups) => ({
    stepMatchArguments: groups.map((group) => ({
      group: { ...group, children: [] },
    })),
  })),
});

const definition = (source: string, line?: number): StepDefinition => ({
  id: source,
  pattern: { source, type: StepDefinitionPatternType.CUCUMBER_EXPRESSION },
  sourceReference: {
    uri: "features/steps.ts",
    ...(line === undefined ? {} : { location: { line } }),
  },
});

test("join and indent: the parts there are, a space between; each line indented", () => {
  expect(join("Scenario:", undefined, "", "Empty cart")).toBe(
    "Scenario: Empty cart",
  );
  expect(indent("one\ntwo", 2)).toBe("  one\n  two");
});

test("a result's message: a failure's stack, else its exception's message, else its own; a pending or skipped step's message; none else", () => {
  const exception = {
    type: "Error",
    message: "boom",
    stackTrace: "Error: boom\n    at a",
  };
  expect(
    extractReportableMessage({
      status: TestStepResultStatus.FAILED,
      duration,
      exception,
      message: "own",
    }),
  ).toBe("Error: boom\n    at a");
  expect(
    extractReportableMessage({
      status: TestStepResultStatus.FAILED,
      duration,
      exception: { type: "Error", message: "boom" },
      message: "own",
    }),
  ).toBe("boom");
  expect(
    extractReportableMessage({
      status: TestStepResultStatus.FAILED,
      duration,
      message: "own",
    }),
  ).toBe("own");
  for (const status of [
    TestStepResultStatus.PENDING,
    TestStepResultStatus.SKIPPED,
  ]) {
    expect(
      extractReportableMessage({ status, duration, exception, message: "own" }),
    ).toBe("boom");
    expect(extractReportableMessage({ status, duration, message: "own" })).toBe(
      "own",
    );
  }
  expect(
    extractReportableMessage({
      status: TestStepResultStatus.PASSED,
      duration,
      message: "own",
    }),
  ).toBeUndefined();
});

test("a step's title: its keyword and arguments in bold, in its status's color; a group without a value or a start left as text", () => {
  expect(
    formatStepTitle(
      testStep([
        { value: "3", start: 7 },
        { start: 9 },
        { value: "x" },
        { value: "cart", start: 22 },
      ]),
      pickleStep("I have 3 apples in my cart"),
      "Given ",
      TestStepResultStatus.PASSED,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe(
    "<green><bold>Given </>I have <bold>3</> apples in my <bold>cart</></>",
  );
  // Text after the last argument.
  expect(
    formatStepTitle(
      testStep([{ value: "3", start: 7 }]),
      pickleStep("I have 3 apples"),
      "Given ",
      TestStepResultStatus.FAILED,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<red><bold>Given </>I have <bold>3</> apples</>");
});

test("a step's title without one match (undefined, or ambiguous): its text as it is", () => {
  const step = pickleStep("I have 3 apples");
  expect(
    formatStepTitle(
      testStep(),
      step,
      "Given ",
      TestStepResultStatus.UNDEFINED,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<blue><bold>Given </>I have 3 apples</>");
  expect(
    formatStepTitle(
      testStep([{ value: "3", start: 7 }], [{ value: "3", start: 7 }]),
      step,
      "Given ",
      TestStepResultStatus.AMBIGUOUS,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<magenta><bold>Given </>I have 3 apples</>");
  expect(
    formatStepTitle(
      { id: "hookless" },
      step,
      "Given ",
      TestStepResultStatus.SKIPPED,
      CUCUMBER_THEME,
      plain,
    ),
  ).toBe("Given I have 3 apples");
});

const docString = { content: "one\n\n  two", mediaType: "json" };
const dataTable = {
  rows: [
    { cells: [{ value: "item" }, { value: "n" }] },
    { cells: [{ value: "apple" }, { value: "12" }, { value: "extra" }] },
  ],
};

test("a doc string: between its quotes, its media type after the first; a data table: each column as wide as its widest cell", () => {
  expect(formatPickleStepArgument({ docString }, plain)).toBe(
    '"""json\none\n\n  two\n"""',
  );
  expect(
    formatPickleStepArgument({ docString: { content: "one" } }, plain),
  ).toBe('"""\none\n"""');
  expect(formatPickleStepArgument({ dataTable }, plain)).toBe(
    "| item  | n  |\n| apple | 12 | extra |",
  );
});

test("a doc string and a data table: the doc string first, the table first only by its index", () => {
  const table = "| item  | n  |\n| apple | 12 | extra |";
  const text = '"""json\none\n\n  two\n"""';
  expect(formatPickleStepArgument({ docString, dataTable }, plain)).toBe(
    `${text}\n${table}`,
  );
  expect(
    formatPickleStepArgument(
      {
        docString: { ...docString, argumentIndex: 2 } as typeof docString,
        dataTable: { ...dataTable, argumentIndex: 1 } as typeof dataTable,
      },
      plain,
    ),
  ).toBe(`${table}\n${text}`);
});

test("a step argument with neither: an error", () => {
  expect(() => formatPickleStepArgument({}, plain)).toThrow(
    "PickleStepArgument must have one of dataTable or docString",
  );
});

test("a source reference: `# <uri>:<line>` in the location's color; no line, no uri", () => {
  expect(
    formatSourceReference(
      { uri: "features/steps.ts", location: { line: 7 } },
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<blackBright># features/steps.ts:7</>");
  expect(
    formatSourceReference({ uri: "features/steps.ts" }, CUCUMBER_THEME, plain),
  ).toBe("# features/steps.ts");
  expect(
    formatSourceReference({ location: { line: 7 } }, CUCUMBER_THEME, plain),
  ).toBe("# (unknown):7");
});

test("an ambiguous step: each matching definition under a bullet, its pattern and its place", () => {
  expect(
    formatAmbiguousStep(
      [definition("I have {int} apples", 3), definition("", 9)],
      CUCUMBER_THEME,
      plain,
    ),
  ).toBe(
    [
      "Multiple matching step definitions found:",
      "  • I have {int} apples # features/steps.ts:3",
      "  •  # features/steps.ts:9",
    ].join("\n"),
  );
  // A theme without a bullet: a space in its place.
  expect(
    formatAmbiguousStep(
      [definition("I have {int} apples")],
      { ...CUCUMBER_THEME, symbol: { bullet: "" } },
      plain,
    ),
  ).toBe(
    "Multiple matching step definitions found:\n    I have {int} apples # features/steps.ts",
  );
});

test("a hook's title: its kind in bold, its name after, in its status's color; an unknown kind or no hook `Hook`", () => {
  const hook = (type?: HookType, name?: string): Hook => ({
    id: "hook",
    sourceReference: {},
    ...(type && { type }),
    ...(name && { name }),
  });
  const titles = (
    [
      HookType.BEFORE_TEST_RUN,
      HookType.AFTER_TEST_RUN,
      HookType.BEFORE_TEST_CASE,
      HookType.AFTER_TEST_CASE,
      HookType.BEFORE_TEST_STEP,
      HookType.AFTER_TEST_STEP,
    ] as const
  ).map((type) =>
    formatHookTitle(
      hook(type),
      TestStepResultStatus.PASSED,
      CUCUMBER_THEME,
      plain,
    ),
  );
  expect(titles).toEqual([
    "BeforeAll",
    "AfterAll",
    "Before",
    "After",
    "BeforeStep",
    "AfterStep",
  ]);
  expect(
    formatHookTitle(
      hook(HookType.BEFORE_TEST_CASE, "sign in"),
      TestStepResultStatus.FAILED,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<red><bold>Before</> (sign in)</>");
  for (const unknown of [undefined, hook(), hook("LATER" as HookType)]) {
    expect(
      formatHookTitle(
        unknown,
        TestStepResultStatus.PASSED,
        CUCUMBER_THEME,
        plain,
      ),
    ).toBe("Hook");
  }
});

test("an error: trimmed, each line in its status's color; a text in a status's color; a status's name", () => {
  expect(
    formatError(
      "\nError: boom\n    at a\n",
      TestStepResultStatus.FAILED,
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<red>Error: boom</>\n<red>    at a</>");
  expect(
    formatForStatus(
      TestStepResultStatus.PENDING,
      "TODO",
      CUCUMBER_THEME,
      tagged,
    ),
  ).toBe("<cyan>TODO</>");
  expect(formatStatusName("UNDEFINED")).toBe("Undefined");
  expect(formatStatusName("pending")).toBe("Pending");
});

test("an undefined parameter type: its name and the expression it's in", () => {
  expect(
    formatUndefinedParameterType({
      name: "color",
      expression: "a {color} ball",
    }),
  ).toBe("'color' in 'a {color} ball'");
});
