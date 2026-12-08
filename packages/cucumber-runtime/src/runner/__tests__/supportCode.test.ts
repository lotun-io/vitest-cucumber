import { IdGenerator } from "@cucumber/messages";
import { describe, expect, test } from "vitest";
import type { Code, SupportCall } from "../../types/supportCode.ts";
import { buildSupportCode } from "../supportCode.ts";

const at = (line: number) => ({ uri: "features/steps.ts", line, column: 1 });
/** What a refused call throws: the runtime's error, `message`, at the call (its place, its method). */
const refused = (message: string, line: number, method: string) =>
  expect.objectContaining({
    name: "RuntimeError",
    message,
    at: [{ place: `features/steps.ts:${String(line)}`, what: method }],
  });
const build = (calls: SupportCall[]) =>
  buildSupportCode(calls, { newId: IdGenerator.incrementing() });

describe("steps", () => {
  test("a cucumber expression, a regular expression, options: matched by core, with their own definition", () => {
    const first = (n: number) => n;
    const second = (word: string) => word;
    const support = build([
      {
        method: "Given",
        args: ["I have {int} cucumbers", first],
        location: at(3),
      },
      {
        method: "When",
        args: [/^I eat (\w+)$/, { timeout: 50 }, second],
        location: at(4),
      },
    ]);
    const [match] = support.library.findAllStepsBy("I have 3 cucumbers");
    expect(match?.args.map((arg) => arg.getValue(null))).toEqual([3]);
    expect(match?.def.sourceReference).toEqual({
      uri: "features/steps.ts",
      location: { line: 3 },
    });
    expect(support.definitionOf(match?.def.fn)?.code).toBe(first);
    const [eat] = support.library.findAllStepsBy("I eat apples");
    expect(support.definitionOf(eat?.def.fn)).toMatchObject({
      code: second,
      timeout: 50,
    });
  });

  test("a definition's function keeps its code's length (cucumber reads it for callbacks)", () => {
    const support = build([
      {
        method: "Then",
        args: ["done", (callback: () => void) => void callback],
        location: at(1),
      },
    ]);
    expect(support.library.findAllStepsBy("done")[0]?.def.fn.length).toBe(1);
  });

  test("invalid arguments (cucumber's checks): the runtime's error at the call", () => {
    expect(() =>
      build([{ method: "Given", args: ["a step", 42], location: at(7) }]),
    ).toThrow(
      refused(
        "Given's second argument should be its options (an object) or its code (a function)",
        7,
        "Given",
      ),
    );
    expect(() =>
      build([{ method: "When", args: [42, () => undefined], location: at(8) }]),
    ).toThrow(
      refused(
        "When's first argument should be its expression (a string or a regular expression)",
        8,
        "When",
      ),
    );
    expect(() =>
      build([
        { method: "Then", args: ["a step", {}, "no code"], location: at(9) },
      ]),
    ).toThrow(
      refused(
        "Then's third argument should be its code (a function)",
        9,
        "Then",
      ),
    );
  });
});

test("an expression cucumber can't compile: the runtime's error at the call, cucumber's reason", () => {
  expect(() =>
    build([
      {
        method: "Given",
        args: ["the extra ({string}) story", () => undefined],
        location: at(6),
      },
    ]),
  ).toThrow(
    refused(
      "Given can't be defined\nAn optional may not contain a parameter type.",
      6,
      "Given",
    ),
  );
  // An undefined parameter type isn't refused here: cucumber reports it as the step runs.
  expect(() =>
    build([
      {
        method: "Given",
        args: ["a {flavor}", () => undefined],
        location: at(7),
      },
    ]),
  ).not.toThrow();
});

test("a hook's tags that aren't a tag expression: the runtime's error at the call, the parser's reason, every kind of hook", () => {
  for (const method of [
    "Before",
    "After",
    "BeforeStep",
    "AfterStep",
  ] as const) {
    expect(() =>
      build([{ method, args: ["@a and", () => undefined], location: at(4) }]),
    ).toThrow(
      refused(
        `${method} can't be defined\nTag expression "@a and" could not be parsed because of syntax error: Expected operand.`,
        4,
        method,
      ),
    );
  }
});

test("a parameter type's name taken (the project's twice, or cucumber's own): the runtime's error at the call that takes it, cucumber's reason", () => {
  const type = (name: string, line: number): SupportCall => ({
    method: "defineParameterType",
    args: [{ name, regexp: /red|blue/ }],
    location: at(line),
  });
  expect(() => build([type("color", 2), type("color", 3)])).toThrow(
    refused(
      "defineParameterType can't be defined\nThere is already a parameter type with name color",
      3,
      "defineParameterType",
    ),
  );
  // Cucumber's own.
  expect(() => build([type("int", 5)])).toThrow(
    refused(
      "defineParameterType can't be defined\nThere is already a parameter type with name int",
      5,
      "defineParameterType",
    ),
  );
});

test("a parameter type cucumber refuses as it builds: the runtime's error at its call, cucumber's reason", () => {
  const type = (options: object, line: number): SupportCall => ({
    method: "defineParameterType",
    args: [options],
    location: at(line),
  });
  expect(() => build([type({ name: "color", regexp: /red/i }, 3)])).toThrow(
    refused(
      "defineParameterType can't be defined\nParameterType Regexps can't use flag 'i'",
      3,
      "defineParameterType",
    ),
  );
  expect(() =>
    build([
      type({ name: "a", regexp: /x/, preferForRegexpMatch: true }, 4),
      type({ name: "b", regexp: /x/, preferForRegexpMatch: true }, 5),
    ]),
  ).toThrow(
    refused(
      "defineParameterType can't be defined\nThere can only be one preferential parameter type per regexp. The regexp /x/ is used for two preferential parameter types, {a} and {b}",
      5,
      "defineParameterType",
    ),
  );
  // Not a string: cucumber's own TypeError, at the call.
  expect(() => build([type({ name: 5, regexp: /x/ }, 6)])).toThrow(
    refused(
      "defineParameterType can't be defined\ntypeName.replace is not a function",
      6,
      "defineParameterType",
    ),
  );
  // The anonymous one is cucumber's.
  expect(() => build([type({ name: "", regexp: /x/ }, 7)])).toThrow(
    refused(
      "defineParameterType can't be defined\nThe anonymous parameter type has already been defined",
      7,
      "defineParameterType",
    ),
  );
});

test("a host's `expressionOf`: each step's cucumber expression as the host reads it, a regular expression as it is", () => {
  const { library } = buildSupportCode(
    [
      {
        method: "Given",
        args: ["the {story} story", () => undefined],
        location: at(1),
      },
      {
        method: "When",
        args: [/^the (\w+) page$/, () => undefined],
        location: at(2),
      },
    ],
    {
      newId: IdGenerator.incrementing(),
      expressionOf: (expression) => expression.replace("{story}", "{string}"),
    },
  );
  expect(
    library
      .findAllStepsBy('the "Primary" story')
      .map(({ args }) => args.map((arg) => arg.getValue(null))),
  ).toEqual([["Primary"]]);
  expect(library.findAllStepsBy("the home page")).toHaveLength(1);
});

test("a step using a parameter type defined after it: matched (cucumber compiles the steps after every parameter type)", () => {
  const { library } = build([
    {
      method: "Given",
      args: ["a {color} car", () => undefined],
      location: at(1),
    },
    {
      method: "defineParameterType",
      args: [{ name: "color", regexp: /red|blue/ }],
      location: at(2),
    },
  ]);
  expect(
    library
      .findAllStepsBy("a red car")
      .map(({ args }) => args.map((arg) => arg.getValue(null))),
  ).toEqual([["red"]]);
});

test("null options: the runtime's error, not a TypeError (cucumber's own check lets null by)", () => {
  const code = () => undefined;
  const withTags =
    "its options (an object), its tags (a string) or its code (a function)";
  const plain = "its options (an object) or its code (a function)";
  for (const [method, args, message] of [
    [
      "Given",
      ["a step", null, code],
      `Given's second argument should be ${plain}`,
    ],
    ["Before", [null, code], `Before's first argument should be ${withTags}`],
    [
      "AfterStep",
      [null, code],
      `AfterStep's first argument should be ${withTags}`,
    ],
    [
      "BeforeAll",
      [null, code],
      `BeforeAll's first argument should be ${plain}`,
    ],
  ] as const) {
    expect(() => build([{ method, args: [...args], location: at(5) }])).toThrow(
      refused(message, 5, method),
    );
  }
});

describe("hooks", () => {
  test("Before/After: options, tags as a string, the code alone; selected by tags", () => {
    const tagged = () => undefined;
    const plain = () => undefined;
    const support = build([
      { method: "Before", args: ["@slow", tagged], location: at(1) },
      {
        method: "Before",
        args: [{ name: "setup", timeout: 10 }, plain],
        location: at(2),
      },
      { method: "After", args: [plain], location: at(3) },
    ]);
    expect(support.library.findAllBeforeHooksBy(["@slow"])).toHaveLength(2);
    const [named] = support.library.findAllBeforeHooksBy([]);
    expect(named?.name).toBe("setup");
    expect(support.definitionOf(named?.fn)).toMatchObject({
      code: plain,
      timeout: 10,
    });
    expect(support.library.findAllAfterHooksBy([])).toHaveLength(1);
  });

  test("BeforeStep/AfterStep stay here, with their tags compiled", () => {
    const support = build([
      {
        method: "BeforeStep",
        args: [{ tags: "@a and not @b" }, () => undefined],
        location: at(1),
      },
      { method: "AfterStep", args: [() => undefined], location: at(2) },
    ]);
    expect(support.beforeStepHooks[0]?.tags?.evaluate(["@a"])).toBe(true);
    expect(support.beforeStepHooks[0]?.tags?.evaluate(["@a", "@b"])).toBe(
      false,
    );
    expect(support.afterStepHooks).toHaveLength(1);
  });

  test('BeforeStep/AfterStep with `null` or `""` tags: no filter, as cucumber\'s', () => {
    const support = build([
      {
        method: "BeforeStep",
        args: [{ tags: null }, () => undefined],
        location: at(1),
      },
      {
        method: "AfterStep",
        args: [{ tags: "" }, () => undefined],
        location: at(2),
      },
    ]);
    expect(support.beforeStepHooks[0]?.tags).toBeUndefined();
    expect(support.afterStepHooks[0]?.tags).toBeUndefined();
  });

  test("BeforeAll/AfterAll: core's run hooks", () => {
    const support = build([
      {
        method: "BeforeAll",
        args: [{ timeout: 5 }, () => undefined],
        location: at(1),
      },
      { method: "AfterAll", args: [() => undefined], location: at(2) },
    ]);
    const [beforeAll] = support.library.getAllBeforeAllHooks();
    expect(support.definitionOf(beforeAll?.fn)?.timeout).toBe(5);
    expect(support.library.getAllAfterAllHooks()).toHaveLength(1);
  });
});

test("parameter types: cucumber's defaults, the transformer called with `this`", () => {
  const support = build([
    {
      method: "defineParameterType",
      args: [
        {
          name: "color",
          regexp: /red|blue/,
          transformer(this: { prefix: string }, value: string) {
            return `${this.prefix}${value}`;
          },
        },
      ],
      location: at(1),
    },
    {
      method: "Given",
      args: ["a {color} ball", () => undefined],
      location: at(2),
    },
  ]);
  const [match] = support.library.findAllStepsBy("a red ball");
  expect(match?.args[0]?.getValue({ prefix: "#" })).toBe("#red");
});

test("the definition function wrapper (the last call's) wraps every cucumber definition, before or after it, with the step's wrapper options", () => {
  const seen: unknown[] = [];
  const wrapperOf = (name: string) => (code: Code, options: unknown) => {
    seen.push([name, options]);
    return (...args: unknown[]) => `${name} ${String(code(...args))}`;
  };
  const support = build([
    {
      method: "setDefinitionFunctionWrapper",
      args: [wrapperOf("replaced")],
      location: at(1),
    },
    {
      method: "Given",
      args: [
        "wrapped",
        { wrapperOptions: { retry: 2 } },
        (value: unknown) => `step${value === undefined ? "" : "!"}`,
      ],
      location: at(2),
    },
    {
      method: "setDefinitionFunctionWrapper",
      args: [wrapperOf("wrapped")],
      location: at(3),
    },
    { method: "Before", args: [() => "hook"], location: at(4) },
  ]);
  const step = support.definitionOf(
    support.library.findAllStepsBy("wrapped")[0]?.def.fn,
  );
  expect(step?.code()).toBe("wrapped step");
  expect(step?.code.length).toBe(1);
  expect(
    support
      .definitionOf(support.library.findAllBeforeHooksBy([])[0]?.fn)
      ?.code(),
  ).toBe("wrapped hook");
  expect(seen).toEqual([
    ["wrapped", { retry: 2 }],
    ["wrapped", undefined],
  ]);
});

test('the definition function wrapper leaves the plugin\'s own definitions (`"@lotun"`) as they are', () => {
  const code = () => "step";
  const support = build([
    {
      method: "setDefinitionFunctionWrapper",
      args: [() => () => "wrapped"],
      location: at(1),
    },
    {
      method: "Given",
      args: ["plain", code],
      location: at(2),
      convention: "@lotun",
    },
  ]);
  expect(
    support.definitionOf(support.library.findAllStepsBy("plain")[0]?.def.fn)
      ?.code,
  ).toBe(code);
});

test("the World class", () => {
  class CustomWorld {
    readonly custom = true;
  }
  const support = build([
    { method: "setWorldConstructor", args: [CustomWorld] },
  ]);
  expect(support.World).toBe(CustomWorld);
});

test("a BeforeAll or AfterAll hook on the coordinator: refused, with what to use instead, at the call's location", () => {
  for (const method of ["BeforeAll", "AfterAll"]) {
    expect(() =>
      build([
        {
          method,
          args: [{ on: "COORDINATOR" }, () => undefined],
          location: at(4),
        },
      ]),
    ).toThrow(
      refused(
        `${method}({ on: "COORDINATOR" }) isn't supported, use Vitest's globalSetup for once-per-run setup`,
        4,
        method,
      ),
    );
  }
  // Another value: what it should be.
  expect(() =>
    build([
      {
        method: "BeforeAll",
        args: [{ on: "SOMEWHERE" }, () => undefined],
        location: at(5),
      },
    ]),
  ).toThrow(
    refused('BeforeAll\'s on option can only be "WORKER"', 5, "BeforeAll"),
  );
  // A worker's hook, `on` given or left out (cucumber's default).
  expect(() =>
    build([
      { method: "BeforeAll", args: [{ on: "WORKER" }, () => undefined] },
      { method: "AfterAll", args: [() => undefined] },
    ]),
  ).not.toThrow();
});

test("the methods the plugin doesn't support: refused, with what to use instead, at the call's location", () => {
  expect(() =>
    build([{ method: "setDefaultTimeout", args: [1000], location: at(3) }]),
  ).toThrow(
    refused(
      "setDefaultTimeout isn't supported, set Vitest's testTimeout and hookTimeout instead",
      3,
      "setDefaultTimeout",
    ),
  );
  expect(() =>
    build([
      {
        method: "setParallelCanAssign",
        args: [() => true],
        location: at(6),
      },
    ]),
  ).toThrow(
    refused(
      "setParallelCanAssign isn't supported, Vitest decides which worker runs each feature file",
      6,
      "setParallelCanAssign",
    ),
  );
});

test("a function the support code didn't define: the runtime's internal error, not a quiet fallback", () => {
  const support = build([]);
  expect(() => support.definitionOf(() => undefined)).toThrow(
    expect.objectContaining({
      message: "a definition the support code didn't define",
      kind: "internal",
    }),
  );
});

test("a refused call's error has the call's recorded stack (a host shows the call's frames)", () => {
  const stack = "Error\n    at features/steps.ts:7:1";
  expect(() =>
    build([{ method: "Given", args: ["a step", 42], location: at(7), stack }]),
  ).toThrow(expect.objectContaining({ callStack: stack }));
});
