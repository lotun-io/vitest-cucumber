// The support code methods and the builder `defineSupport()` and `createExtension()` give
// (`../defineSupport.ts`): what each call records, on its builder (`../recording.ts`: the list a
// runtime is made of), each stage's methods, `.extend()`'s names (an `extend` call each, in order),
// each extension added once per support, and the plugin's errors at the user's call.
import { afterEach, expect, test, vi } from "vitest";
import type { Builder, Extension } from "../../../types/api.ts";
import { recordingKey } from "../../../utils/names.ts";
import { version } from "../../../utils/version.ts";
import {
  After,
  AfterAll,
  AfterStep,
  Before,
  BeforeAll,
  BeforeStep,
  createExtension,
  defineSupport,
  Given,
  Then,
  When,
} from "../defineSupport.ts";
import * as recording from "../recording.ts";
import { startRecording, stopRecording } from "../recording.ts";

afterEach(() => {
  stopRecording();
});

/** A recorded stack's first frame: where the user made the call. */
const firstFrame = (stack = "") =>
  stack.split("\n").find((line) => line.trim().startsWith("at ")) ?? "";

/** What `call` throws. */
const thrownBy = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    return error as Error;
  }
  throw new Error("nothing thrown");
};

const code = () => undefined;

/** A recording's calls' methods but `extend`, and each step's pattern (`Given x`). */
const names = () =>
  stopRecording()
    .calls.filter(({ method }) => method !== "extend")
    .map(({ method, args }) =>
      method === "defineParameterType"
        ? `{${(args[0] as { name: string }).name}}`
        : typeof args[0] === "string"
          ? `${method} ${args[0]}`
          : method,
    );

test("a call of another copy of the plugin is in the same recording", async () => {
  const copy = await vi.importActual<typeof recording>("../recording.ts?copy");
  expect(copy.record).not.toBe(recording.record);
  const theirs = () => {
    copy.record("Given", ["the copy's", code], theirs);
  };
  startRecording();
  Given("ours", code);
  theirs();
  expect(names()).toEqual(["Given ours", "Given the copy's"]);
  expect(theirs).toThrow(
    "Given can only be called while the support code loads",
  );
});

test("a call of another version of the plugin is an error at the user's call", () => {
  const shared = globalThis as { [recordingKey]?: { version: string } };
  startRecording();
  shared[recordingKey] = { ...shared[recordingKey], version: "0.0.1" };
  const error = thrownBy(() => {
    Given("a step", code);
  });
  expect(error.message).toBe(
    `[@lotun/vitest-cucumber] two versions of the plugin: 0.0.1 loads the support code, this Given is ${version}'s. Install one version in both places`,
  );
  expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
  expect(stopRecording().calls).toEqual([]);
});

test("each method's call is recorded in order, as the plugin's own, its stack the user's call's", () => {
  startRecording();
  Given("a step", code);
  When(/a step/, code);
  Then("a step", code);
  Before({ tags: "@a" }, code);
  After(code);
  BeforeStep(code);
  AfterStep(code);
  BeforeAll(code);
  AfterAll(code);
  const { calls, supportStacks } = stopRecording();

  expect(calls.map(({ method, args }) => ({ method, args }))).toEqual([
    { method: "Given", args: ["a step", code] },
    { method: "When", args: [/a step/, code] },
    { method: "Then", args: ["a step", code] },
    { method: "Before", args: [{ tags: "@a" }, code] },
    { method: "After", args: [code] },
    { method: "BeforeStep", args: [code] },
    { method: "AfterStep", args: [code] },
    { method: "BeforeAll", args: [code] },
    { method: "AfterAll", args: [code] },
  ]);
  for (const call of calls) {
    expect(call.convention).toBe("@lotun/vitest-cucumber");
    expect(firstFrame(call.stack)).toContain("defineSupport.test.ts");
  }
  // No `defineSupport` call.
  expect(supportStacks).toEqual([]);
});

test("`defineSupport()`'s builder: what it extends, its makers, each parameter type, at the user's calls, each on its builder; its result the root's functions alone", () => {
  const context = () => ({ db: "up" });
  const world = () => ({ cart: [] as string[] });
  const transformer = (_: unknown, text: string) => text.length;
  /** What each `.define()` was given. */
  const given: unknown[] = [];
  const money = createExtension((eb) =>
    eb.parameterType("money", { regexp: /\$\d+/ }).define((support) => {
      given.push(support);
      support.Given("{money}", code);
    }),
  );

  startRecording();
  const support = defineSupport((sb) =>
    sb
      .extend({ money })
      .context(context)
      .world(world)
      .parameterType(
        "color",
        {
          regexp: /red|blue/,
          useForSnippets: false,
          preferForRegexpMatch: true,
        },
        transformer,
      )
      .parameterType("size", { regexp: ["S", "M"] })
      .define((own) => {
        given.push(own);
      }),
  );
  support.Given("a step", code);
  const { calls, supportStacks } = stopRecording();

  expect(
    calls.map(({ method, args, builder }) => ({ method, args, builder })),
  ).toEqual([
    { method: "extend", args: [money, "money"], builder: undefined },
    {
      method: "defineParameterType",
      args: [{ name: "money", regexp: /\$\d+/ }],
      builder: money,
    },
    { method: "Given", args: ["{money}", code], builder: money },
    { method: "makeContext", args: [context], builder: undefined },
    { method: "makeWorld", args: [world], builder: undefined },
    {
      method: "defineParameterType",
      args: [
        {
          name: "color",
          regexp: /red|blue/,
          transformer,
          useForSnippets: false,
          preferForRegexpMatch: true,
        },
      ],
      builder: undefined,
    },
    {
      method: "defineParameterType",
      args: [{ name: "size", regexp: ["S", "M"] }],
      builder: undefined,
    },
    { method: "Given", args: ["a step", code], builder: undefined },
  ]);
  for (const call of calls) {
    expect(call.convention).toBe("@lotun/vitest-cucumber");
    expect(firstFrame(call.stack)).toContain("defineSupport.test.ts");
  }
  // The support's own calls name no builder at all (`builder` absent, not `undefined`).
  expect(calls.filter((call) => "builder" in call)).toHaveLength(2);
  // The call itself: one per project, which its host checks by these.
  expect(supportStacks).toHaveLength(1);
  expect(firstFrame(supportStacks[0])).toContain("defineSupport.test.ts");
  // The root's functions, frozen, no builder's method; the support's `.define()` given the same,
  // the extension's its own (recording on it).
  expect(support).toEqual({
    Given,
    When,
    Then,
    Before,
    After,
    BeforeStep,
    AfterStep,
    BeforeAll,
    AfterAll,
  });
  expect(Object.isFrozen(support)).toBe(true);
  expect(given[1]).toEqual(support);
  expect(given[0]).not.toEqual(support);
  expect(Object.keys(given[0] as object)).toEqual(Object.keys(support));
});

test("an extension's builder: its makers its `makeContext` and `makeWorld`, every call on it", () => {
  const context = () => ({ calls: 0 });
  const world = () => ({ response: undefined });
  const http = createExtension((eb) =>
    eb
      .context(context)
      .world(world)
      .define(({ BeforeAll: run }) => {
        run(code);
      }),
  );

  startRecording();
  defineSupport((sb) => sb.extend({ http }));
  const { calls } = stopRecording();

  expect(
    calls.map(({ method, args, builder }) => ({ method, args, builder })),
  ).toEqual([
    { method: "extend", args: [http, "http"], builder: undefined },
    { method: "makeContext", args: [context], builder: http },
    { method: "makeWorld", args: [world], builder: http },
    { method: "BeforeAll", args: [code], builder: http },
  ]);
});

test("`defineSupport()` alone, a builder without makers: no maker recorded (the runtime's `undefined`)", () => {
  startRecording();
  defineSupport();
  defineSupport((sb) => sb.parameterType("n", { regexp: /\d/ }));
  defineSupport((sb) => sb);
  const { calls, supportStacks } = stopRecording();

  expect(calls.map(({ method }) => method)).toEqual(["defineParameterType"]);
  expect(supportStacks).toHaveLength(3);
});

test("each stage has its type's methods alone (what the types take away isn't there at run time)", () => {
  const methods: string[][] = [];
  const keys = (stage: object) => {
    methods.push(Object.keys(stage));
  };
  startRecording();
  defineSupport((sb) => {
    keys(sb);
    const extended = sb.extend({ none: createExtension((eb) => eb) });
    keys(extended);
    const timed = extended.timeouts({});
    keys(timed);
    const context = timed.context(code);
    keys(context);
    const world = context.world(code);
    keys(world);
    const types = world.parameterType("n", { regexp: /\d/ });
    keys(types);
    const defined = types.define(code);
    keys(defined);
    return defined;
  });
  defineSupport((sb) =>
    sb.extend({
      own: createExtension((eb) => {
        keys(eb);
        return eb;
      }),
    }),
  );

  expect(methods).toEqual([
    ["extend", "timeouts", "context", "world", "parameterType", "define"],
    ["extend", "timeouts", "context", "world", "parameterType", "define"],
    ["context", "world", "parameterType", "define"],
    ["world", "parameterType", "define"],
    ["parameterType", "define"],
    ["parameterType", "define"],
    ["define"],
    // An extension's builder: no `.timeouts()`, the project's alone.
    ["extend", "context", "world", "parameterType", "define"],
  ]);
});

test("`.timeouts()`: the recording's, no call of the runtime's; none without it", () => {
  startRecording();
  const defaults = { step: 5_000, hook: 0, globalHook: "@slow" };
  defineSupport((sb) => sb.timeouts(defaults));
  defaults.step = 1;
  expect(stopRecording()).toMatchObject({
    calls: [],
    timeouts: { step: 5_000, hook: 0, globalHook: "@slow" },
  });
  startRecording();
  defineSupport((sb) => sb);
  expect(stopRecording().timeouts).toEqual({});
  // `null` (JavaScript's alone) is none given.
  startRecording();
  const none = { timeout: null as never };
  defineSupport((sb) =>
    sb
      .context(none, code)
      .world(none, code)
      .parameterType("size", { regexp: /S/, ...none }, code),
  );
  expect(stopRecording().calls).toHaveLength(3);
  startRecording();
  defineSupport((sb) => sb.timeouts({ step: null as never, hook: 5 }));
  expect(stopRecording().timeouts).toEqual({ step: undefined, hook: 5 });
});

test("`.extend()`'s names: an `extend` call each, in the object's order, on its builder; one extension under two names, its function run once; a name of an extension's builder the support's too", () => {
  const money = createExtension((eb) =>
    eb.parameterType("money", { regexp: /\d+/ }),
  );
  const cart = createExtension((eb) => eb.extend({ shop: money }));

  startRecording();
  defineSupport((sb) => sb.extend({ shop: cart, cash: money, coins: money }));
  const { calls } = stopRecording();

  expect(
    calls.map(({ method, args, builder }) => ({ method, args, builder })),
  ).toEqual([
    { method: "extend", args: [cart, "shop"], builder: undefined },
    { method: "extend", args: [money, "shop"], builder: cart },
    {
      method: "defineParameterType",
      args: [{ name: "money", regexp: /\d+/ }],
      builder: money,
    },
    { method: "extend", args: [money, "cash"], builder: undefined },
    { method: "extend", args: [money, "coins"], builder: undefined },
  ]);
});

test("an extension added once per support, depth first, the first time it's reached: a diamond, an extension extended again, its function run once", () => {
  const runs: string[] = [];
  const money = createExtension((eb) => {
    runs.push("money");
    return eb
      .parameterType("money", { regexp: /\d+/ })
      .define(({ Given: step }) => step("money", code));
  });
  const cart = createExtension((eb) => {
    runs.push("cart");
    return eb.extend({ money }).define(({ Given: step }) => step("cart", code));
  });
  const payments = createExtension((eb) => {
    runs.push("payments");
    return eb
      .extend({ money })
      .define(({ Given: step }) => step("payments", code));
  });
  const shop = createExtension((eb) => {
    runs.push("shop");
    return eb
      .extend({ cart, payments })
      .define(({ Given: step }) => step("shop", code));
  });

  startRecording();
  defineSupport((sb) => sb.extend({ shop }).extend({ money, cart }));

  expect(names()).toEqual([
    "{money}",
    "Given money",
    "Given cart",
    "Given payments",
    "Given shop",
  ]);
  expect(runs).toEqual(["shop", "cart", "money", "payments"]);
});

test("an extension never extended records nothing; each support adds its own (one per project: a recording each)", () => {
  const runs: string[] = [];
  const money = createExtension((eb) => {
    runs.push("money");
    return eb.parameterType("money", { regexp: /\d+/ });
  });
  createExtension(() => {
    throw new Error("never run");
  });

  expect(runs).toEqual([]);
  for (const recording of [1, 2]) {
    startRecording();
    defineSupport((sb) => sb.extend({ money }));
    expect(names(), `recording ${String(recording)}`).toEqual(["{money}"]);
  }
  expect(runs).toEqual(["money", "money"]);
});

test("two extensions extending each other: each added once, marked before its own extensions run (no loop)", () => {
  /** `b`, made after `a`, which extends it. */
  const later: { b?: Extension } = {};
  const a = createExtension((eb) =>
    eb
      .extend({ b: later.b as Extension })
      .define(({ Given: step }) => step("a", code)),
  );
  const b = createExtension((eb) =>
    eb.extend({ a }).define(({ Given: step }) => step("b", code)),
  );
  later.b = b;

  startRecording();
  defineSupport((sb) => sb.extend({ a, b }));

  expect(names()).toEqual(["Given b", "Given a"]);
});

test("an extension another copy of the plugin made (its registered key): added as this copy's", () => {
  const foreign = Object.freeze({
    [Symbol.for("@lotun/vitest-cucumber:extension")]: (eb: {
      parameterType: (name: string, definition: object) => unknown;
    }) => eb.parameterType("money", { regexp: /\d+/ }),
  });

  startRecording();
  defineSupport((sb) => sb.extend({ foreign } as never));

  expect(names()).toEqual(["{money}"]);
});

test("`createExtension()` records nothing, anywhere (a library's module loads when it's imported): a frozen value, its function kept", () => {
  const define = () => undefined as never;
  const extension = createExtension(define);

  expect(Object.isFrozen(extension)).toBe(true);
  expect(Object.keys(extension)).toEqual([]);
  expect(
    Object.getOwnPropertySymbols(extension).map((symbol) => [
      symbol,
      (extension as Record<symbol, unknown>)[symbol],
    ]),
  ).toEqual([[Symbol.for("@lotun/vitest-cucumber:extension"), define]]);
});

test("the makers' and a parameter type's `timeout`: recorded as given, the support's and an extension's", () => {
  const make = () => ({});
  startRecording();
  const shop = createExtension((eb) =>
    eb.context({ timeout: 0 }, make).world({ timeout: "slow" }, make),
  );
  defineSupport((sb) =>
    sb
      .extend({ shop })
      .context({ timeout: 5 }, make)
      .world({}, make)
      .parameterType("card", { regexp: /x/, timeout: 7 }),
  );
  const { calls } = stopRecording();
  expect(calls.slice(1).map(({ method, args }) => [method, args])).toEqual([
    ["makeContext", [{ timeout: 0 }, make]],
    ["makeWorld", [{ timeout: "slow" }, make]],
    ["makeContext", [{ timeout: 5 }, make]],
    ["makeWorld", [{}, make]],
    ["defineParameterType", [{ name: "card", regexp: /x/, timeout: 7 }]],
  ]);
});

/** A refused call: what it is, the call, the error's message. */
const refused: [what: string, call: () => unknown, message: string][] = [
  [
    "an argument that isn't a function",
    () => defineSupport(42 as never),
    "defineSupport's argument should be a function (given its builder)",
  ],
  [
    "a function returning a promise",
    () => defineSupport((async (sb: unknown) => Promise.resolve(sb)) as never),
    "defineSupport's function returned a promise, build the support as it's called (synchronously)",
  ],
  [
    "default timeouts that aren't an object",
    () => defineSupport((sb) => sb.timeouts(5 as never)),
    "timeouts' argument should be an object ({ step, hook, globalHook })",
  ],
  [
    "a default timeout of another name",
    () => defineSupport((sb) => sb.timeouts({ steps: 5 } as never)),
    'timeouts has no "steps", give it step, hook or globalHook',
  ],
  [
    "a default timeout that isn't a number or a name",
    () => defineSupport((sb) => sb.timeouts({ step: true as never })),
    "timeouts' step should be a number of milliseconds or a tag's name (a string)",
  ],
  [
    "a context maker that isn't a function",
    () => defineSupport((sb) => sb.context(42 as never)),
    "context's first argument should be its options (an object) or its maker (a function)",
  ],
  [
    "a context's options without its maker",
    () => defineSupport((sb) => sb.context({ timeout: 5 }, 42 as never)),
    "context's second argument should be its maker (a function)",
  ],
  [
    "a World's timeout that isn't a number or a name",
    () =>
      defineSupport((sb) =>
        sb.world({ timeout: true as never }, () => undefined),
      ),
    "world's timeout option should be a number of milliseconds or a tag's name (a string)",
  ],
  [
    "a parameter type's timeout that isn't a number or a name",
    () =>
      defineSupport((sb) =>
        sb.parameterType("card", { regexp: /x/, timeout: NaN }),
      ),
    "parameterType(\"card\")'s timeout option should be a number of milliseconds or a tag's name (a string)",
  ],
  [
    "a World maker that isn't a function",
    () =>
      defineSupport((sb) =>
        sb.extend({ broken: createExtension((eb) => eb.world(42 as never)) }),
      ),
    "world's first argument should be its options (an object) or its maker (a function)",
  ],
  [
    "a parameter type's name that isn't a string",
    () => defineSupport((sb) => sb.parameterType(42 as never, { regexp: /x/ })),
    "parameterType's name should be a string (the name a step writes in braces: {name})",
  ],
  [
    "a parameter type's options that aren't an object",
    () => defineSupport((sb) => sb.parameterType("n", "x" as never)),
    `parameterType("n")'s options should be an object (its regexp, timeout, …)`,
  ],
  [
    "a parameter type's transformer that isn't a function",
    () =>
      defineSupport((sb) =>
        sb.parameterType("n", { regexp: /x/ }, "x" as never),
      ),
    `parameterType("n")'s third argument should be its transformer (a function)`,
  ],
  [
    "an extension that isn't createExtension's (a cast object)",
    () =>
      defineSupport((sb) =>
        sb.extend({ shop: { parameterTypes: {} } } as never),
      ),
    `extend's "shop" should be an extension made with createExtension()`,
  ],
  [
    "an extension given as it is, unnamed",
    () =>
      defineSupport((sb) => sb.extend(createExtension((eb) => eb) as never)),
    "extend's argument should be its extensions by name (an object: .extend({ shop }))",
  ],
  [
    "an array of extensions",
    () =>
      defineSupport((sb) => sb.extend([createExtension((eb) => eb)] as never)),
    "extend's argument should be its extensions by name (an object: .extend({ shop }))",
  ],
  [
    "a name that's a symbol",
    () =>
      defineSupport((sb) =>
        sb.extend({ [Symbol("shop")]: createExtension((eb) => eb) } as never),
      ),
    "extend's names should be strings, name each extension by a string key",
  ],
  [
    "a name that's an array index",
    () =>
      defineSupport((sb) =>
        sb.extend({
          shop: createExtension((eb) => eb),
          1: createExtension((eb) => eb),
        }),
      ),
    `extend's name "1" is an array index (JavaScript lists those first, not in their written order), give it another name`,
  ],
  [
    "a name given twice in one builder (its second `.extend()`)",
    () =>
      defineSupport((sb) =>
        sb
          .extend({ shop: createExtension((eb) => eb) })
          .extend({ shop: createExtension((eb) => eb) } as never),
      ),
    `extend's name "shop" is this builder's already, give each extension its own name`,
  ],
  [
    "an extension whose function returns a promise",
    () =>
      defineSupport((sb) =>
        sb.extend({
          slow: createExtension((async (eb: unknown) =>
            Promise.resolve(eb)) as never),
        }),
      ),
    `the extension "slow"'s function returned a promise, build it as it's called (synchronously)`,
  ],
  [
    ".define() given no function",
    () =>
      defineSupport((sb) =>
        sb.extend({ broken: createExtension((eb) => eb.define(42 as never)) }),
      ),
    "define's argument should be a function (given the builder's functions: Given, Before, …)",
  ],
  [
    ".define()'s function returning a promise",
    () =>
      defineSupport((sb) =>
        sb.extend({
          broken: createExtension((eb) =>
            eb.define((async () => undefined) as never),
          ),
        }),
      ),
    "define's function returned a promise, define the steps and hooks as it's called (synchronously)",
  ],
  [
    "createExtension() given no function",
    () => createExtension(42 as never),
    "createExtension's argument should be a function (given its builder)",
  ],
];

test.for(refused)(
  "%s: the plugin's error at the user's call",
  ([, call, message]) => {
    startRecording();
    const error = thrownBy(call);

    expect(error.message).toBe(`[@lotun/vitest-cucumber] ${message}`);
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
    // Nothing of the refused call (an extension's `extend`, recorded before its function runs,
    // aside).
    expect(
      stopRecording().calls.filter(({ method }) => method !== "extend"),
    ).toEqual([]);
  },
);

const outsideLoading: [name: string, call: () => unknown][] = [
  [
    "Given",
    () => {
      Given("a step", code);
    },
  ],
  ["defineSupport", () => defineSupport()],
];

test.for(outsideLoading)(
  "%s called while no support code loads: the plugin's error at the call",
  ([name, call]) => {
    const error = thrownBy(call);

    expect(error.message).toBe(
      `[@lotun/vitest-cucumber] ${name} can only be called while the support code loads (a support file's top level)`,
    );
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
  },
);

test("`.timeouts()`, `.context()` or `.world()` a second time on one builder: the plugin's error, a list of both calls, the first one kept; each builder has its own", () => {
  const secondly = (call: () => unknown) => {
    const { message, errors } = thrownBy(call) as AggregateError;
    const places = errors.map((place: Error) => {
      expect(message).toContain(` ${place.message} is called twice, keep one`);
      return firstFrame(place.stack);
    });
    expect(places).toHaveLength(2);
    expect(new Set(places).size).toBe(2);
    for (const place of places) {
      expect(place).toContain("defineSupport.test.ts");
    }
    return message;
  };
  const messages: string[] = [];
  startRecording();
  const shop = createExtension((eb) => {
    eb.context(code);
    messages.push(secondly(() => eb.context({ timeout: 5 }, code)));
    eb.world(code);
    messages.push(secondly(() => eb.world(code)));
    return eb;
  });
  defineSupport((sb) => {
    sb.extend({ shop });
    sb.timeouts({ step: 5 });
    messages.push(secondly(() => sb.timeouts({ hook: 5 })));
    sb.context(code);
    messages.push(secondly(() => sb.context(code)));
    sb.world(code);
    messages.push(secondly(() => sb.world(code)));
    return sb;
  });

  expect(messages).toEqual(
    ["context", "world", "timeouts", "context", "world"].map(
      (name) => `[@lotun/vitest-cucumber] ${name} is called twice, keep one`,
    ),
  );
  const { calls, timeouts } = stopRecording();
  expect(timeouts).toEqual({ step: 5 });
  expect(calls.map(({ method, builder }) => [method, builder])).toEqual([
    ["extend", undefined],
    ["makeContext", shop],
    ["makeWorld", shop],
    ["makeContext", undefined],
    ["makeWorld", undefined],
  ]);
});

test("a builder kept and called once no support code loads: its error names the call", () => {
  let kept!: Builder;
  startRecording();
  defineSupport((sb) => (kept = sb));
  stopRecording();

  for (const [name, call] of [
    ["world", () => kept.world(code)],
    ["parameterType", () => kept.parameterType("n", { regexp: /\d/ })],
  ] as const) {
    const error = thrownBy(call);
    expect(error.message).toBe(
      `[@lotun/vitest-cucumber] ${name} can only be called while the support code loads (a support file's top level)`,
    );
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
  }
});

test("a call the user's function made without a frame of its own (Safari's tail call; here a bound function, none in V8 either): at the call given the function", () => {
  /** The line of this file `stack` starts at. */
  const lineOf = (stack?: string) =>
    Number(/defineSupport\.test\.ts:(\d+):/.exec(firstFrame(stack))?.[1]);
  const frameless = (pattern: string) =>
    (Given as (pattern: string, code: () => void) => void).bind(
      undefined,
      pattern,
      code,
    ) as never;

  startRecording();
  const here = lineOf(new Error("here").stack);
  const whole = createExtension(frameless("an extension's function"));
  const defined = createExtension((eb) =>
    eb.define(frameless("what .define() is given")),
  );
  defineSupport((sb) => sb.extend({ whole, defined }));
  defineSupport(frameless("defineSupport's function"));
  Given("after them", code);
  const { calls } = stopRecording();

  expect(
    calls
      .filter(({ method }) => method !== "extend")
      .map(({ args, stack }) => [args[0], lineOf(stack) - here]),
  ).toEqual([
    ["an extension's function", 1],
    ["what .define() is given", 3],
    ["defineSupport's function", 6],
    ["after them", 7],
  ]);
});
