// The support code methods and `defineSupport` (`../defineSupport.ts`): what each call records
// (`../recording.ts`: the list a runtime is made of) and the plugin's errors at the user's call.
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
  When(/a step/, { timeout: 100 }, code);
  Then("a step", code);
  Before({ tags: "@a" }, code);
  After(code);
  BeforeStep(code);
  AfterStep(code);
  BeforeAll(code);
  AfterAll({ timeout: 100 }, code);
  const { calls, supportStacks } = stopRecording();

  expect(calls.map(({ method, args }) => ({ method, args }))).toEqual([
    { method: "Given", args: ["a step", code] },
    { method: "When", args: [/a step/, { timeout: 100 }, code] },
    { method: "Then", args: ["a step", code] },
    { method: "Before", args: [{ tags: "@a" }, code] },
    { method: "After", args: [code] },
    { method: "BeforeStep", args: [code] },
    { method: "AfterStep", args: [code] },
    { method: "BeforeAll", args: [code] },
    { method: "AfterAll", args: [{ timeout: 100 }, code] },
  ]);
  for (const call of calls) {
    expect(call.convention).toBe("@lotun/vitest-cucumber");
    expect(call).not.toHaveProperty("label");
    expect(firstFrame(call.stack)).toContain("defineSupport.test.ts");
  }
  // No `defineSupport` call.
  expect(supportStacks).toEqual([]);
});

test("`defineSupport`: its context, its World and each parameter type recorded, its methods the root's", () => {
  const context = () => ({ db: "up" });
  const world = () => ({ cart: [] as string[] });
  const transformer = (_world: unknown, text: string) => text.length;

  startRecording();
  const support = defineSupport({
    context,
    world,
    parameterTypes: {
      color: {
        regexp: /red|blue/,
        transformer,
        useForSnippets: false,
        preferForRegexpMatch: true,
      },
      size: { regexp: ["S", "M"] },
    },
  });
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
      label: undefined,
    },
    {
      method: "defineParameterType",
      args: [{ name: "size", regexp: ["S", "M"] }],
      label: undefined,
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
  expect(support.Given).toBe(Given);
  expect(support.AfterAll).toBe(AfterAll);
});

test("`defineSupport` without `context` and `world`: no call of theirs (the runtime's `undefined`)", () => {
  startRecording();
  defineSupport();
  defineSupport({});
  defineSupport({ context: undefined, world: undefined });
  const { calls, supportStacks } = stopRecording();

  expect(calls).toEqual([]);
  expect(supportStacks).toHaveLength(3);
});

test.for(["context", "world"] as const)(
  "`defineSupport`'s %s that isn't a function: the plugin's error at the call",
  (name) => {
    startRecording();
    const error = thrownBy(() => defineSupport({ [name]: 42 } as never));

    expect(error.message).toBe(
      `[@lotun/vitest-cucumber] defineSupport's ${name} should be a function`,
    );
    expect(firstFrame(error.stack)).toContain("defineSupport.test.ts");
    expect(stopRecording().calls).toEqual([]);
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
  ["defineSupport", () => defineSupport({ world: () => ({}) })],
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
