// The support code methods, `defineSupport()`'s builder and `createExtension()`'s
// (`../defineSupport.ts`): what each call records (`../recording.ts`: the list a runtime is made
// of), each extension added once per support, and the plugin's errors at the user's call.
import { afterEach, expect, test } from "vitest";
import type { Extension, SupportBuilder } from "../../../types/api.ts";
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

/** A recording's calls' methods, and each step's pattern (`Given x`). */
const names = () =>
  stopRecording().calls.map(({ method, args }) =>
    method === "defineParameterType"
      ? `{${(args[0] as { name: string }).name}}`
      : typeof args[0] === "string"
        ? `${method} ${args[0]}`
        : method,
  );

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
    expect(call).not.toHaveProperty("label");
    expect(firstFrame(call.stack)).toContain("defineSupport.test.ts");
  }
  // No `defineSupport` call.
  expect(supportStacks).toEqual([]);
});

test("`defineSupport()`'s builder: its makers, each parameter type and each extension's calls recorded in order, at the user's calls; its result the root's functions alone", () => {
  const context = () => ({ db: "up" });
  const world = () => ({ cart: [] as string[] });
  const transformer = (_world: unknown, text: string) => text.length;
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
    sb({ context, world })
      .parameterType("color", {
        regexp: /red|blue/,
        transformer,
        useForSnippets: false,
        preferForRegexpMatch: true,
      })
      .extend(money)
      .parameterType("size", { regexp: ["S", "M"] }),
  );
  support.Given("a step", code);
  const { calls, supportStacks } = stopRecording();

  expect(
    calls.map(({ method, args, label }) => ({ method, args, label })),
  ).toEqual([
    {
      method: "makeContext",
      args: [context],
      label: "defineSupport's context",
    },
    { method: "makeWorld", args: [world], label: "defineSupport's world" },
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
      label: ".parameterType",
    },
    {
      method: "defineParameterType",
      args: [{ name: "money", regexp: /\$\d+/ }],
      label: ".parameterType",
    },
    { method: "Given", args: ["{money}", code], label: undefined },
    {
      method: "defineParameterType",
      args: [{ name: "size", regexp: ["S", "M"] }],
      label: ".parameterType",
    },
    { method: "Given", args: ["a step", code], label: undefined },
  ]);
  for (const call of calls) {
    expect(call.convention).toBe("@lotun/vitest-cucumber");
    expect(firstFrame(call.stack)).toContain("defineSupport.test.ts");
  }
  // The call itself: one per project, which its host checks by these.
  expect(supportStacks).toHaveLength(1);
  expect(firstFrame(supportStacks[0])).toContain("defineSupport.test.ts");
  // The root's functions, frozen, no builder's method; `.define()` given the same.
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
  expect(given).toEqual([support]);
});

test("`defineSupport()` alone, a builder without makers: no maker recorded (the runtime's `undefined`)", () => {
  startRecording();
  defineSupport();
  defineSupport((sb) => sb.parameterType("n", { regexp: /\d/ }));
  defineSupport((sb) => sb({}));
  const { calls, supportStacks } = stopRecording();

  expect(calls.map(({ method }) => method)).toEqual(["defineParameterType"]);
  expect(supportStacks).toHaveLength(3);
});

test("out of order at run time (plain JavaScript; TypeScript refuses it): recorded as it's called, the order nothing to the runtime", () => {
  startRecording();
  defineSupport((sb) => {
    sb.parameterType("n", { regexp: /\d/ });
    sb({ world: code });
    return sb;
  });

  expect(names()).toEqual(["{n}", "makeWorld"]);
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
    return eb.extend(money).define(({ Given: step }) => step("cart", code));
  });
  const payments = createExtension((eb) => {
    runs.push("payments");
    return eb.extend(money).define(({ Given: step }) => step("payments", code));
  });
  const shop = createExtension((eb) => {
    runs.push("shop");
    return eb
      .extend(cart)
      .extend(payments)
      .define(({ Given: step }) => step("shop", code));
  });

  startRecording();
  defineSupport((sb) => sb.extend(shop).extend(money).extend(cart));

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
    defineSupport((sb) => sb.extend(money));
    expect(names(), `recording ${String(recording)}`).toEqual(["{money}"]);
  }
  expect(runs).toEqual(["money", "money"]);
});

test("two extensions extending each other: each added once, marked before its own extensions run (no loop)", () => {
  /** `b`, made after `a`, which extends it. */
  const later: { b?: Extension } = {};
  const a = createExtension((eb) =>
    eb
      .extend(later.b as Extension)
      .define(({ Given: step }) => step("a", code)),
  );
  const b = createExtension((eb) =>
    eb.extend(a).define(({ Given: step }) => step("b", code)),
  );
  later.b = b;

  startRecording();
  defineSupport((sb) => sb.extend(a).extend(b));

  expect(names()).toEqual(["Given b", "Given a"]);
});

test("an extension another copy of the plugin made (its registered key): added as this copy's", () => {
  const foreign = Object.freeze({
    [Symbol.for("@lotun/vitest-cucumber.extension")]: (eb: {
      parameterType: (name: string, definition: object) => unknown;
    }) => eb.parameterType("money", { regexp: /\d+/ }),
  });

  startRecording();
  defineSupport((sb) => sb.extend(foreign as never));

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
  ).toEqual([[Symbol.for("@lotun/vitest-cucumber.extension"), define]]);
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
    "a builder given no object",
    () => defineSupport((sb) => sb(undefined as never)),
    "defineSupport's builder should be given an object (its context and world makers)",
  ],
  [
    "a builder given another key",
    () => defineSupport((sb) => sb({ world: code, wrld: code } as never)),
    "defineSupport's builder has no maker wrld, keep context and world",
  ],
  [
    "a maker that isn't a function",
    () => defineSupport((sb) => sb({ world: 42 as never })),
    "defineSupport's world should be a function",
  ],
  [
    "the makers twice",
    () =>
      defineSupport((sb) => {
        sb({ context: code });
        return sb({ world: code });
      }),
    "defineSupport's builder is given its makers twice, keep one call",
  ],
  [
    "a parameter type's name that isn't a string",
    () => defineSupport((sb) => sb.parameterType(42 as never, { regexp: /x/ })),
    ".parameterType's name should be a string (the name a step writes in braces: {name})",
  ],
  [
    "a parameter type's definition that isn't an object",
    () => defineSupport((sb) => sb.parameterType("n", "x" as never)),
    `.parameterType("n")'s definition should be an object (its regexp, transformer, …)`,
  ],
  [
    "an extension that isn't createExtension's (a cast object)",
    () => defineSupport((sb) => sb.extend({ parameterTypes: {} } as never)),
    ".extend's argument should be an extension (createExtension's)",
  ],
  [
    "an extension whose function returns a promise",
    () =>
      defineSupport((sb) =>
        sb.extend(
          createExtension((async (eb: unknown) =>
            Promise.resolve(eb)) as never),
        ),
      ),
    "the extension's function returned a promise, define it as it's called (synchronously)",
  ],
  [
    "an extension's builder given a value",
    () =>
      defineSupport((sb) =>
        sb.extend(
          createExtension((eb) =>
            (eb as unknown as (world: unknown) => typeof eb)({ cart: [] }),
          ),
        ),
      ),
    "an extension's builder takes no argument, name the World it needs as its type (eb<World>())",
  ],
  [
    ".define() given no function",
    () =>
      defineSupport((sb) =>
        sb.extend(createExtension((eb) => eb.define(42 as never))),
      ),
    ".define's argument should be a function (given the support's functions: Given, Before, …)",
  ],
  [
    ".define()'s function returning a promise",
    () =>
      defineSupport((sb) =>
        sb.extend(
          createExtension((eb) => eb.define((async () => undefined) as never)),
        ),
      ),
    ".define's function returned a promise, define the steps and hooks as it's called (synchronously)",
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
    // Nothing of the refused call (the first makers before the second's refused, theirs).
    expect(
      stopRecording().calls.filter(
        ({ method }) => method !== "makeContext" && method !== "makeWorld",
      ),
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

test("a builder kept and called once no support code loads: its error names the call", () => {
  let kept!: SupportBuilder;
  startRecording();
  defineSupport((sb) => (kept = sb));
  stopRecording();

  for (const [name, call] of [
    ["defineSupport's world", () => kept({ world: code })],
    [".parameterType", () => kept.parameterType("n", { regexp: /\d/ })],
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
    Given.bind(undefined, pattern, code) as never;

  startRecording();
  const here = lineOf(new Error("here").stack);
  const whole = createExtension(frameless("an extension's function"));
  const defined = createExtension((eb) =>
    eb.define(frameless("what .define() is given")),
  );
  defineSupport((sb) => sb.extend(whole).extend(defined));
  defineSupport(frameless("defineSupport's function"));
  Given("after them", code);
  const { calls } = stopRecording();

  expect(
    calls.map(({ args, stack }) => [args[0], lineOf(stack) - here]),
  ).toEqual([
    ["an extension's function", 1],
    ["what .define() is given", 3],
    ["defineSupport's function", 6],
    ["after them", 7],
  ]);
});
