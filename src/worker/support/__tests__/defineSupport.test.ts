// The support code methods and `defineSupport()`'s chain (`../defineSupport.ts`): what each call
// records (`../recording.ts`: the list a runtime is made of) and the plugin's errors at the user's
// call.
import { afterEach, expect, test } from "vitest";
import {
  After,
  AfterAll,
  AfterStep,
  Before,
  BeforeAll,
  BeforeStep,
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

test("`defineSupport()`'s chain: its context, its World, each extension's parameter types then its steps recorded, in order; its methods the root's", () => {
  const context = () => ({ db: "up" });
  const world = () => ({ cart: [] as string[] });
  const transformer = (_world: unknown, text: string) => text.length;
  /** What each extension's `steps` was given. */
  const given: unknown[] = [];

  startRecording();
  const support = defineSupport()
    .context(context)
    .world(world)
    .extend({
      parameterTypes: {
        color: {
          regexp: /red|blue/,
          transformer,
          useForSnippets: false,
          preferForRegexpMatch: true,
        },
        size: { regexp: ["S", "M"] },
      },
      steps: (methods) => {
        given.push(methods);
        methods.Given("a {color} step", code);
      },
    })
    .extend({
      steps: (methods) => {
        given.push(methods);
        methods.After(code);
      },
    })
    .extend({ parameterTypes: { n: { regexp: /\d/ } } });
  support.Given("a step", code);
  const { calls, supportStacks } = stopRecording();

  expect(
    calls.map(({ method, args, label }) => ({ method, args, label })),
  ).toEqual([
    {
      method: "makeContext",
      args: [context],
      label: "defineSupport().context",
    },
    { method: "makeWorld", args: [world], label: "defineSupport().world" },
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
      label: "defineSupport().extend",
    },
    {
      method: "defineParameterType",
      args: [{ name: "size", regexp: ["S", "M"] }],
      label: "defineSupport().extend",
    },
    { method: "Given", args: ["a {color} step", code], label: undefined },
    { method: "After", args: [code], label: undefined },
    {
      method: "defineParameterType",
      args: [{ name: "n", regexp: /\d/ }],
      label: "defineSupport().extend",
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
  // One object for the chain, its methods the root's; each extension's `steps` given those methods
  // alone (its type's `SupportOf`: no chain in it).
  expect(support.Given).toBe(Given);
  expect(support.AfterAll).toBe(AfterAll);
  expect(given).toHaveLength(2);
  for (const methods of given) {
    expect(methods).toMatchObject({ Given, When, Then, After, AfterAll });
    expect(methods).not.toHaveProperty("extend");
  }
});

test("`defineSupport()` without `.context()` and `.world()`, an extension without either key: no call of theirs (the runtime's `undefined`)", () => {
  startRecording();
  defineSupport();
  defineSupport().extend({});
  const { calls, supportStacks } = stopRecording();

  expect(calls).toEqual([]);
  expect(supportStacks).toHaveLength(2);
});

test("`.extend()` after `.context()`, or alone: in order (the World `undefined`)", () => {
  startRecording();
  defineSupport()
    .context(code)
    .extend({ parameterTypes: { n: { regexp: /\d/ } } });
  defineSupport().extend({ steps: ({ Given: step }) => step("x", code) });

  expect(stopRecording().calls.map(({ method }) => method)).toEqual([
    "makeContext",
    "defineParameterType",
    "Given",
  ]);
});

test("out of order at run time (plain JavaScript; TypeScript refuses it): recorded as it's called, the order nothing to the runtime", () => {
  startRecording();
  const support = defineSupport() as unknown as {
    extend: (extension: object) => unknown;
    world: (make: unknown) => unknown;
    context: (make: unknown) => unknown;
  };
  support.extend({ parameterTypes: { n: { regexp: /\d/ } } });
  support.world(code);
  support.context(code);

  expect(stopRecording().calls.map(({ method }) => method)).toEqual([
    "defineParameterType",
    "makeWorld",
    "makeContext",
  ]);
});

/** A chain's call the plugin refuses: what it is, the call, the error's message. */
const refused: [what: string, call: () => unknown, message: string][] = [
  [
    ".context() that isn't given a function",
    () => defineSupport().context(42 as never),
    "defineSupport().context's argument should be a function",
  ],
  [
    ".world() that isn't given a function",
    () => defineSupport().world(undefined as never),
    "defineSupport().world's argument should be a function",
  ],
  [
    ".world() twice",
    () =>
      (
        defineSupport().world(code) as unknown as {
          world: (make: unknown) => unknown;
        }
      ).world(code),
    "defineSupport().world is called twice, keep one",
  ],
  [
    ".world() twice, after .extend()",
    () =>
      (
        defineSupport().world(code).extend({}) as unknown as {
          world: (make: unknown) => unknown;
        }
      ).world(code),
    "defineSupport().world is called twice, keep one",
  ],
  [
    ".context() twice, on the first value",
    () => {
      const support = defineSupport();
      support.context(code);
      support.context(code);
    },
    "defineSupport().context is called twice, keep one",
  ],
  [
    ".extend() that isn't given an object",
    () => defineSupport().extend(undefined as never),
    "defineSupport().extend's argument should be an object (its parameterTypes and steps)",
  ],
  [
    ".extend()'s parameterTypes that isn't an object",
    () => defineSupport().extend({ parameterTypes: "n" as never }),
    "defineSupport().extend's parameterTypes should be an object (each parameter type by its name)",
  ],
  [
    ".extend()'s steps that isn't a function",
    () => defineSupport().extend({ steps: {} as never }),
    "defineSupport().extend's steps should be a function (given the support, defining its steps)",
  ],
  [
    ".extend()'s steps returning a promise",
    () => defineSupport().extend({ steps: async () => {} }),
    "defineSupport().extend's steps returned a promise, define the steps as it's called (synchronously)",
  ],
];

test.for(refused)(
  "`defineSupport()` with %s: the plugin's error at the call",
  ([, call, message]) => {
    startRecording();
    const error = thrownBy(call);

    expect(error.message).toBe(`[@lotun/vitest-cucumber] ${message}`);
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
    // Nothing of the refused call (a `.context()` before it, its own: the second's refused).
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

test("the chain called once no support code loads: its error names the call (`.context()`, `.world()`, `.extend()`)", () => {
  startRecording();
  const support = defineSupport();
  stopRecording();

  for (const [name, call] of [
    ["context", () => support.context(code)],
    ["world", () => support.world(code)],
    [
      "extend",
      () => support.extend({ parameterTypes: { n: { regexp: /\d/ } } }),
    ],
  ] as const) {
    const error = thrownBy(call);
    expect(error.message).toBe(
      `[@lotun/vitest-cucumber] defineSupport().${name} can only be called while the support code loads (a support file's top level)`,
    );
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
  }
});
