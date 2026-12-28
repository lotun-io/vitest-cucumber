import { describe, expect, test } from "vitest";
import {
  conventionsWith,
  presetConventions,
} from "../../../__tests__/presets.ts";
import type { HostParameterType } from "../../../types/runtimeEnvironment.ts";
import type { Code, SupportCall } from "../../../types/supportCode.ts";
import { RuntimeError } from "../../../utils/errors.ts";
import { IdGenerator } from "../../../utils/idGenerator.ts";
import { conventionRules } from "../conventions.ts";
import { builtInParameterType } from "../parameterTypes.ts";
import { buildSupportCode } from "../supportCode.ts";

/** Both presets' conventions' rules, as a host gives them. */
const rulesOf = conventionRules(presetConventions());

const at = (line: number) => ({ uri: "features/steps.ts", line, column: 1 });
/** A call's recorded stack, as a V8 host records it: its first frame the call (`line`). */
const recordedAt = (line: number) =>
  `Error\n    at features/steps.ts:${String(line)}:1`;
/**
 * What a refused call throws: the user's error, `message`, at the call (its frames the call's
 * recorded stack, at `line`); a definition cucumber refuses, `cause` its reason (a matcher of
 * cucumber's error's message; the error without its frames).
 */
const refused = (message: string, line: number, cause?: unknown) =>
  expect.objectContaining({
    name: "Error",
    message,
    stack: `Error: ${message}\n    at features/steps.ts:${String(line)}:1`,
    ...(cause !== undefined && {
      cause: expect.objectContaining({ message: cause, stack: "" }),
    }),
  });
/** A call as a test writes it: its convention may be left out (the helper it's given to has one). */
type Written = Omit<SupportCall, "convention"> &
  Partial<Pick<SupportCall, "convention">>;

/**
 * The support code of `calls`, each with its recorded stack at its location's line, a call of no
 * convention cucumber's.
 */
const build = (
  calls: Written[],
  options: Partial<Parameters<typeof buildSupportCode>[1]> = {},
) =>
  buildSupportCode(
    calls.map((call) => ({
      convention: "@cucumber/cucumber" as const,
      ...(call.location && { stack: recordedAt(call.location.line) }),
      ...call,
    })),
    {
      newId: IdGenerator.incrementing(),
      parameterTypes: [],
      coordinator: false,
      rulesOf,
      ...options,
    },
  );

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
      ownTimeout: expect.any(Function),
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
      ),
    );
    expect(() =>
      build([{ method: "When", args: [42, () => undefined], location: at(8) }]),
    ).toThrow(
      refused(
        "When's first argument should be its expression (a string or a regular expression)",
        8,
      ),
    );
    expect(() =>
      build([
        { method: "Then", args: ["a step", {}, "no code"], location: at(9) },
      ]),
    ).toThrow(
      refused("Then's third argument should be its code (a function)", 9),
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
      "Given can't be defined",
      6,
      expect.stringContaining("An optional may not contain a parameter type."),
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

test("an option of the wrong type (cucumber's checks): the runtime's error at the call, every kind of definition", () => {
  const code = () => undefined;
  const timeout = { timeout: "5s" };
  for (const [method, args] of [
    ["Given", ["a step", timeout, code]],
    ["Before", [timeout, code]],
    ["AfterStep", [timeout, code]],
    ["BeforeAll", [timeout, code]],
  ] as const) {
    expect(() => build([{ method, args: [...args], location: at(5) }])).toThrow(
      refused(
        `${method}'s timeout option should be a number of milliseconds`,
        5,
      ),
    );
  }
  for (const method of [
    "Before",
    "After",
    "BeforeStep",
    "AfterStep",
  ] as const) {
    expect(() =>
      build([{ method, args: [{ tags: ["@a"] }, code], location: at(6) }]),
    ).toThrow(
      refused(
        `${method}'s tags option should be a tag expression (a string)`,
        6,
      ),
    );
  }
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
        `${method} can't be defined`,
        4,
        expect.stringContaining(
          `Tag expression "@a and" could not be parsed because of syntax error: Expected operand.`,
        ),
      ),
    );
  }
});

test("a parameter type's name taken (the project's twice, or cucumber's own): the runtime's error at the call that takes it, cucumber's reason", () => {
  const type = (name: string, line: number): Written => ({
    method: "defineParameterType",
    args: [{ name, regexp: /red|blue/ }],
    location: at(line),
  });
  expect(() => build([type("color", 2), type("color", 3)])).toThrow(
    refused(
      "parameter type {color} can't be defined",
      3,
      expect.stringContaining(
        "There is already a parameter type with name color",
      ),
    ),
  );
  // Cucumber's own.
  expect(() => build([type("int", 5)])).toThrow(
    refused(
      "parameter type {int} can't be defined",
      5,
      expect.stringContaining(
        "There is already a parameter type with name int",
      ),
    ),
  );
});

test("a parameter type cucumber refuses as it builds: the runtime's error at its call, cucumber's reason", () => {
  const type = (options: object, line: number): Written => ({
    method: "defineParameterType",
    args: [options],
    location: at(line),
  });
  expect(() => build([type({ name: "color", regexp: /red/i }, 3)])).toThrow(
    refused(
      "parameter type {color} can't be defined",
      3,
      expect.stringContaining("ParameterType Regexps can't use flag 'i'"),
    ),
  );
  expect(() =>
    build([
      type({ name: "a", regexp: /x/, preferForRegexpMatch: true }, 4),
      type({ name: "b", regexp: /x/, preferForRegexpMatch: true }, 5),
    ]),
  ).toThrow(
    refused(
      "parameter type {b} can't be defined",
      5,
      expect.stringContaining(
        "There can only be one preferential parameter type per regexp. The regexp /x/ is used for two preferential parameter types, {a} and {b}",
      ),
    ),
  );
  // Not a string: cucumber's own TypeError, at the call.
  expect(() => build([type({ name: 5, regexp: /x/ }, 6)])).toThrow(
    refused(
      "parameter type {5} can't be defined",
      6,
      expect.stringContaining("typeName.replace is not a function"),
    ),
  );
  // The anonymous one is cucumber's.
  expect(() => build([type({ name: "", regexp: /x/ }, 7)])).toThrow(
    refused(
      "parameter type {} can't be defined",
      7,
      expect.stringContaining(
        "The anonymous parameter type has already been defined",
      ),
    ),
  );
});

describe("a host's own parameter types, as built-in as cucumber's", () => {
  const story = {
    method: "Given",
    args: ["the {story} story", () => undefined],
    location: at(1),
  } satisfies Written;
  /**
   * `calls` built with the host's `parameterTypes` (default: `{story}`, an alias of `{string}`), a
   * call of no convention the plugin's.
   */
  const withAliases = (
    calls: Written[],
    parameterTypes: HostParameterType[] = [
      {
        ...builtInParameterType("string"),
        name: "story",
        useForSnippets: false,
      },
    ],
  ) =>
    buildSupportCode(
      calls.map((call) => ({
        convention: "@lotun/vitest-cucumber" as const,
        ...call,
      })),
      {
        newId: IdGenerator.incrementing(),
        parameterTypes,
        coordinator: false,
        rulesOf,
      },
    );

  test("a built-in type renamed: its match and value, the step's expression as written, no parameter type message", () => {
    const { library } = withAliases([story]);
    expect(
      [
        'the "Primary" story',
        "the 'Big \\'one\\'' story",
        "the Primary story",
      ].map((text) =>
        library
          .findAllStepsBy(text)
          .map(({ args }) => args.map((arg) => arg.getValue(null))),
      ),
    ).toEqual([[["Primary"]], [["Big 'one'"]], []]);
    expect(
      library
        .toEnvelopes()
        .flatMap(({ stepDefinition, parameterType }) =>
          parameterType
            ? ["a parameter type message"]
            : stepDefinition
              ? [stepDefinition.pattern.source]
              : [],
        ),
    ).toEqual(["the {story} story"]);
  });

  test("not for snippets: the type's alone; for snippets: both, the alias first (cucumber sorts them by name)", () => {
    const { library } = withAliases([]);
    expect(
      library
        .getExpressionGenerator()
        .generateExpressions('the "Primary" story')
        .map(({ source }) => source),
    ).toEqual(["the {string} story"]);
    expect(
      withAliases([], [{ ...builtInParameterType("string"), name: "story" }])
        .library.getExpressionGenerator()
        .generateExpressions('the "Primary" story')
        .map(({ source }) => source),
    ).toEqual(["the {story} story", "the {string} story"]);
  });

  test("a type of its own: cucumber's `defineParameterType` options, used as a built-in one", () => {
    const { library } = withAliases(
      [
        {
          method: "Given",
          args: ["a {color} car", () => undefined],
          location: at(1),
        },
      ],
      [
        {
          name: "color",
          regexp: /red|blue/,
          transformer: (name) => name.toUpperCase(),
        },
      ],
    );
    expect(
      library
        .findAllStepsBy("a red car")
        .map(({ args }) => args.map((arg) => arg.getValue(null))),
    ).toEqual([["RED"]]);
    expect(
      library.toEnvelopes().filter(({ parameterType }) => parameterType),
    ).toEqual([]);
  });

  test("the support code defining a type of its name: the user's error at the call, cucumber's its cause", () => {
    let thrown: unknown;
    try {
      withAliases([
        {
          method: "defineParameterType",
          args: [{ name: "story", regexp: /\w+/ }],
          location: at(4),
        },
      ]);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({ kind: "user" });
    expect((thrown as Error).cause).toMatchObject({
      message: "There is already a parameter type with name story",
    });
  });

  test("an expression cucumber refuses: its error quotes it as written", () => {
    let thrown: unknown;
    try {
      withAliases([
        { ...story, args: ["the {story} story (", () => undefined] },
      ]);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as Error).cause).toMatchObject({
      message: expect.stringContaining("the {story} story (\n") as string,
    });
  });

  test("its cost, cucumber's own for {float} and {double}: a regular expression's group of the built-in type's pattern matches both, ambiguous", () => {
    const { library } = withAliases([
      {
        method: "Given",
        args: [
          /^the ("([^"\\]*(\\.[^"\\]*)*)"|'([^'\\]*(\\.[^'\\]*)*)') page$/,
          () => undefined,
        ],
        location: at(1),
      },
    ]);
    expect(() => library.findAllStepsBy('the "home" page')).toThrow(
      "matches multiple parameter types",
    );
  });

  test("a host's mistake (a built-in type cucumber hasn't, a name cucumber refuses): a bug, the runtime's own error", () => {
    for (const [mistake, message] of [
      [
        () => builtInParameterType("nope"),
        "{nope} isn't one of cucumber's built-in parameter types",
      ],
      [
        () =>
          withAliases(
            [],
            [{ ...builtInParameterType("string"), name: "a(b)" }],
          ),
        "the host's parameter type {a(b)} can't be defined",
      ],
    ] as const) {
      let thrown: unknown;
      try {
        mistake();
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toMatchObject({ kind: "internal" });
      expect((thrown as Error).message).toBe(message);
    }
  });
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
      refused(message, 5),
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
      ownTimeout: expect.any(Function),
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
    expect(support.definitionOf(beforeAll?.fn)?.ownTimeout()).toBe(5);
    expect(support.library.getAllAfterAllHooks()).toHaveLength(1);
  });

  test("`\"@lotun/vitest-cucumber\"`: a hook's `tags` and `timeout` read, nothing else; a wrong one refused, a step's too", () => {
    const convention = "@lotun/vitest-cucumber" as const;
    const options = { name: "setup", timeout: 5, tags: "@slow" };
    const support = build([
      {
        method: "Before",
        args: [options, () => undefined],
        location: at(1),
        convention,
      },
      {
        method: "BeforeStep",
        args: [options, () => undefined],
        location: at(2),
        convention,
      },
    ]);
    const [before] = support.library.findAllBeforeHooksBy(["@slow"]);
    expect(before?.name).toBeUndefined();
    expect(support.definitionOf(before?.fn)?.ownTimeout()).toBe(5);
    expect(support.library.findAllBeforeHooksBy([])).toHaveLength(0);
    expect(support.beforeStepHooks[0]?.ownTimeout()).toBe(5);
    expect(support.beforeStepHooks[0]?.tags?.evaluate(["@slow"])).toBe(true);
    for (const [method, args, message] of [
      [
        "BeforeAll",
        [{}],
        "BeforeAll's second argument should be its code (a function)",
      ],
      [
        "BeforeAll",
        [{ timeout: true }, () => undefined],
        "BeforeAll's timeout option should be a number of milliseconds or a tag's name (a string)",
      ],
      [
        "After",
        [{ timeout: NaN }, () => undefined],
        "After's timeout option should be a number of milliseconds or a tag's name (a string)",
      ],
      [
        "makeWorld",
        [{ timeout: 5 }],
        "makeWorld's second argument should be its maker (a function)",
      ],
      [
        "Given",
        ["a step", {}],
        "Given's third argument should be its code (a function)",
      ],
      [
        "Given",
        ["a step", { timeout: {} }, () => undefined],
        "Given's timeout option should be a number of milliseconds or a tag's name (a string)",
      ],
      [
        "Before",
        ["@slow", () => undefined],
        "Before's first argument should be its options (an object) or its code (a function)",
      ],
    ] as const) {
      expect(() =>
        build([{ method, args: [...args], location: at(3), convention }]),
      ).toThrow(refused(message, 3));
    }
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

test("a wrapper's one function for every definition: each definition its own length, the function untouched, called with the definition's `this`", () => {
  // As cucumber's `arity`: a function of each definition's own, calling the wrapper's.
  const shared = function (this: unknown, ...args: unknown[]) {
    return [this, ...args];
  };
  const support = build([
    {
      method: "setDefinitionFunctionWrapper",
      args: [() => shared],
      location: at(1),
    },
    { method: "Given", args: ["none", () => undefined], location: at(2) },
    {
      method: "Given",
      args: ["one", (value: unknown) => value],
      location: at(3),
    },
  ]);
  const codeOf = (text: string) =>
    support.definitionOf(support.library.findAllStepsBy(text)[0]?.def.fn)?.code;
  expect(codeOf("none")?.length).toBe(0);
  expect(codeOf("one")?.length).toBe(1);
  expect(shared.length).toBe(0);
  expect(codeOf("one")?.call("world", "a")).toEqual(["world", "a"]);
});

test('the definition function wrapper leaves the plugin\'s own definitions (`"@lotun/vitest-cucumber"`) as they are', () => {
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
      convention: "@lotun/vitest-cucumber",
    },
  ]);
  expect(
    support.definitionOf(support.library.findAllStepsBy("plain")[0]?.def.fn)
      ?.code,
  ).toBe(code);
});

test("the settings calls: each the last one's, cucumber's `-1` the runtime's `0`", () => {
  const parallelCanAssign = () => true;
  const support = build([
    { method: "setDefaultTimeout", args: [1000] },
    { method: "setDefaultTimeout", args: [-1] },
    { method: "setParallelCanAssign", args: [() => false] },
    { method: "setParallelCanAssign", args: [parallelCanAssign] },
  ]);
  expect(support.settings).toEqual({
    timeouts: { hook: 0, globalHook: 0, step: 0 },
    parallelCanAssign,
  });
  expect(build([]).settings).toEqual({});
});

test("a World's and a context's maker: kept by its builder (none, the project's)", () => {
  const convention = "@lotun/vitest-cucumber";
  const makeContext = () => ({});
  const builder = {};
  const support = build([
    { method: "makeWorld", args: [(made: unknown) => made], convention },
    { method: "makeContext", args: [makeContext], convention, builder },
  ]);
  expect([...support.worldMakers.keys()]).toEqual([undefined]);
  expect([...support.contextMakers.keys()]).toEqual([builder]);
  expect(support.contextMakers.get(builder)?.make).toBe(makeContext);
  // The plugin's convention reads `makeWorld`'s function as given `{ context, extensions, signal }`.
  const extensions = { storybook: { story: "cart--empty" } };
  const { signal } = new AbortController();
  expect(
    support.worldMakers.get(undefined)?.make("the context", {
      parameters: undefined,
      attach: () => undefined,
      extensions,
      signal,
    }),
  ).toEqual({ context: "the context", extensions, signal });
});

test("`setWorldConstructor`: the last one's World, as cucumber's; it replaces a `makeWorld` call's, and a later one it", () => {
  const lotun = "@lotun/vitest-cucumber";
  const constructorOf = (Class: unknown): SupportCall => ({
    method: "setWorldConstructor",
    args: [Class],
    convention: "@cucumber/cucumber",
  });
  const makeWorld: SupportCall = {
    method: "makeWorld",
    args: [() => "made"],
    convention: lotun,
  };
  class First {
    readonly name = "first";
  }
  class Second {
    readonly name = "second";
  }
  const worldOf = (calls: SupportCall[]) =>
    build(calls)
      .worldMakers.get(undefined)
      ?.make(undefined, {
        parameters: undefined,
        attach: () => undefined,
        extensions: {},
        signal: new AbortController().signal,
      });
  expect(worldOf([constructorOf(First), constructorOf(Second)])).toBeInstanceOf(
    Second,
  );
  expect(worldOf([makeWorld, constructorOf(First)])).toBeInstanceOf(First);
  expect(worldOf([constructorOf(First), makeWorld])).toBe("made");
});

test("a BeforeAll or AfterAll hook's target, where the run has a coordinator: kept on its definition, cucumber's default the worker", () => {
  const support = build(
    [
      { method: "BeforeAll", args: [{ on: "COORDINATOR" }, () => undefined] },
      { method: "BeforeAll", args: [{ on: "WORKER" }, () => undefined] },
      { method: "AfterAll", args: [() => undefined] },
    ],
    { coordinator: true },
  );
  const targets = [
    ...support.library.getAllBeforeAllHooks(),
    ...support.library.getAllAfterAllHooks(),
  ].map(({ fn }) => support.definitionOf(fn).on);
  expect(targets).toEqual(["COORDINATOR", "WORKER", "WORKER"]);
});

test("a hook on the coordinator where the run has none (`coordinator: false`): refused at the call's location", () => {
  // Cucumber's: the plugin's convention reads no `on` (a run hook takes its code alone).
  for (const convention of ["@cucumber/cucumber"] as const) {
    for (const method of ["BeforeAll", "AfterAll"]) {
      expect(() =>
        build(
          [
            {
              method,
              args: [{ on: "COORDINATOR" }, () => undefined],
              location: at(4),
              convention,
            },
          ],
          {
            newId: IdGenerator.incrementing(),
            parameterTypes: [],
            coordinator: false,
            rulesOf,
          },
        ),
      ).toThrow(refused(`${method}({ on: "COORDINATOR" }) isn't supported`, 4));
    }
  }
});

test("a hook's on option that's neither target: what it should be", () => {
  expect(() =>
    build([
      {
        method: "BeforeAll",
        args: [{ on: "SOMEWHERE" }, () => undefined],
        location: at(5),
      },
    ]),
  ).toThrow(
    refused('BeforeAll\'s on option should be "WORKER" or "COORDINATOR"', 5),
  );
});

/** A settings call's function argument. */
const makerForm = "its options (an object) or its maker (a function)";
const settingFunction = () => undefined;

test.for([
  ["@cucumber/cucumber", "makeWorld", settingFunction],
  ["@cucumber/cucumber", "makeContext", settingFunction],
  ["@lotun/vitest-cucumber", "setWorldConstructor", Date],
  ["@lotun/vitest-cucumber", "setDefaultTimeout", 1000],
  ["@lotun/vitest-cucumber", "setParallelCanAssign", settingFunction],
] as const)(
  "a settings call its convention doesn't take (%s's %s): refused at the call's location (what to use instead is the host's to say)",
  ([convention, method, argument]) => {
    expect(() =>
      build([{ method, args: [argument], location: at(3), convention }]),
    ).toThrow(refused(`${method} isn't supported`, 3));
  },
);

test.for([
  ["@lotun/vitest-cucumber", "makeWorld", makerForm],
  ["@lotun/vitest-cucumber", "makeContext", makerForm],
  ["@cucumber/cucumber", "setWorldConstructor", "a function"],
  ["@cucumber/cucumber", "setDefaultTimeout", "a number of milliseconds"],
  ["@cucumber/cucumber", "setParallelCanAssign", "a function"],
] as const)(
  "a settings call with a wrong argument (%s's %s): the user's error at the call",
  ([convention, method, what]) => {
    expect(() =>
      build([{ method, args: ["wrong"], location: at(5), convention }]),
    ).toThrow(refused(`${method}'s first argument should be ${what}`, 5));
  },
);

test("a function the support code didn't define: the runtime's internal error, not a quiet fallback", () => {
  const support = build([]);
  let thrown: unknown;
  try {
    support.definitionOf(() => undefined);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toMatchObject({
    message: "a definition the support code didn't define",
  });
  expect(thrown).toMatchObject({ kind: "internal" });
});

test("a refused call's error: the user's, its frames the call's recorded stack (a host shows the call's code), none without one", () => {
  const stack =
    "Error\n    at features/steps.ts:7:1\n    at features/index.ts:2:1";
  let thrown: unknown;
  try {
    buildSupportCode(
      [
        {
          method: "Given",
          args: ["a step", 42],
          convention: "@lotun/vitest-cucumber",
          stack,
        },
      ],
      {
        newId: IdGenerator.incrementing(),
        parameterTypes: [],
        coordinator: false,
        rulesOf,
      },
    );
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toMatchObject({ kind: "user" });
  expect((thrown as Error).stack).toBe(
    "Error: Given's second argument should be its options (an object) or its code (a function)\n    at features/steps.ts:7:1\n    at features/index.ts:2:1",
  );
  expect(() =>
    buildSupportCode(
      [
        {
          method: "Given",
          args: ["a step", 42],
          convention: "@lotun/vitest-cucumber",
        },
      ],
      {
        newId: IdGenerator.incrementing(),
        parameterTypes: [],
        coordinator: false,
        rulesOf,
      },
    ),
  ).toThrow(expect.objectContaining({ stack: "" }));
});

test("anything else thrown at a call (not the runtime's: the user's wrapper's, as it wraps): the error itself, its frames the call's recorded stack, a V8 one under its own first line, a Firefox or Safari one as it is", () => {
  /** What a step whose definition function wrapper throws throws, its recorded stack `stack`. */
  const thrownWith = (stack: string) => {
    try {
      buildSupportCode(
        [
          {
            method: "setDefinitionFunctionWrapper",
            args: [
              () => {
                throw new TypeError("the wrapper's own");
              },
            ],
            convention: "@cucumber/cucumber",
          },
          {
            method: "Given",
            args: ["a step", () => undefined],
            convention: "@cucumber/cucumber",
            location: at(3),
            stack,
          },
        ],
        {
          newId: IdGenerator.incrementing(),
          parameterTypes: [],
          coordinator: false,
          rulesOf,
        },
      );
    } catch (error) {
      return error as Error;
    }
    throw new Error("nothing thrown");
  };
  const v8 = thrownWith(
    "Error\n    at features/steps.ts:3:1\n    at features/index.ts:9:1",
  );
  expect(v8).toBeInstanceOf(TypeError);
  expect(v8).not.toBeInstanceOf(RuntimeError);
  expect(v8.stack).toBe(
    `TypeError: the wrapper's own\n    at features/steps.ts:3:1\n    at features/index.ts:9:1`,
  );
  const firefox =
    "@http://localhost:63315/features/steps.ts:3:1\n@http://localhost:63315/features/index.ts:9:1";
  expect(thrownWith(firefox).stack).toBe(firefox);
});

test("a parameter type without its options: the user's error at the call", () => {
  expect(() =>
    build([
      { method: "defineParameterType", args: [undefined], location: at(5) },
    ]),
  ).toThrow(
    refused(
      "defineParameterType's first argument should be its options (an object)",
      5,
    ),
  );
});

describe("what a convention's reader throws", () => {
  /** What building a `BeforeAll` call (at line 4) throws, its convention's `runHook` `runHook`. */
  const thrownBy = (runHook: () => never) => {
    try {
      buildSupportCode(
        [
          {
            method: "BeforeAll",
            args: [() => undefined],
            convention: "@lotun/vitest-cucumber",
            location: at(4),
            stack: recordedAt(4),
          },
        ],
        {
          newId: IdGenerator.incrementing(),
          parameterTypes: [],
          coordinator: false,
          rulesOf: conventionRules(
            conventionsWith("@lotun/vitest-cucumber", (own) => ({
              ...own,
              parseArguments: { ...own.parseArguments, runHook },
            })),
          ),
        },
      );
    } catch (error) {
      return error;
    }
    throw new Error("nothing thrown");
  };

  test("the user's error (a `RuntimeError`'s): at the call, its frames the call's, its cause kept", () => {
    const cause = new Error("the host's reason");
    const thrown = thrownBy(() => {
      throw new RuntimeError("no run hooks in this host", {
        kind: "user",
        cause,
      });
    });
    expect(thrown).toEqual(refused("no run hooks in this host", 4));
    expect((thrown as Error).cause).toBe(cause);
    expect(thrown).toMatchObject({ kind: "user" });
  });

  test("anything else: the reader broke, the runtime's internal error naming it, its cause what was thrown", () => {
    const broken = new TypeError("options is undefined");
    const thrown = thrownBy(() => {
      throw broken;
    });
    expect(thrown).toMatchObject({
      message:
        'convention "@lotun/vitest-cucumber"\'s parseArguments.runHook broke reading a BeforeAll call',
      cause: broken,
    });
    expect(thrown).toMatchObject({ kind: "internal" });
  });

  test("the runtime's own bug: as it is", () => {
    const bug = new RuntimeError("a bug", { kind: "internal" });
    expect(
      thrownBy(() => {
        throw bug;
      }),
    ).toBe(bug);
  });
});
