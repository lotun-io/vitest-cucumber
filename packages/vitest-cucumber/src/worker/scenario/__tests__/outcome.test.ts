import type {
  InvocationScenario,
  ScenarioRun,
  SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import {
  call,
  cucumberCall,
  runtimeOf,
  scenarioRun,
  supportFile,
  uri,
} from "../../__tests__/scenarioRun.ts";
import { outcomeOf, type ScenarioOf, shownFailure } from "../outcome.ts";

const feature = `Feature: Cart

  Scenario: Paying
    Given a cart
    And a card
`;

const scenario: ScenarioOf = {
  root: "/project",
  uri,
  colors: false,
  callFrames: new Map(),
};

const passes = () => {};
/** What a step's or hook's code gets of its scenario. */
interface UserScenario {
  scenario: Pick<InvocationScenario, "skip" | "pending">;
}

/** Code that skips its scenario. */
const skips = ({ scenario: { skip } }: UserScenario) => skip();
/** Code that leaves its scenario pending. */
const leavesPending = ({ scenario: { pending } }: UserScenario) => pending();

/** Code that throws `value` (any value: a step's code may throw one that's no error). */
const throws = (value: unknown) => () => {
  throw value;
};

/** The outcome of the feature's scenario on `calls`. */
const outcome = async (
  calls: SupportCall[],
  options: Parameters<typeof scenarioRun>[2] = {},
  of: ScenarioOf = scenario,
) => outcomeOf(await scenarioRun(feature, calls, options), of);

/** The one error of an outcome that failed with one. */
const onlyError = (from: Awaited<ReturnType<typeof outcome>>) => {
  if (!("failures" in from) || from.failures.length !== 1) {
    throw new Error(`not one failure: ${JSON.stringify(from)}`);
  }
  return from.failures[0]?.value as Error;
};

test("a scenario that passed asks nothing of its test", async () => {
  expect(
    await outcome([
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", passes),
    ]),
  ).toEqual({});
});

test("a step's error is the failure as it was thrown, the step's place in the feature file its frame", async () => {
  const error = new Error("no card");
  expect(
    await outcome([
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", () => {
        throw error;
      }),
    ]),
  ).toEqual({
    failures: [
      {
        value: error,
        frame: { file: "/project/features/cart.feature", line: 5, column: 5 },
      },
    ],
  });
});

test("a value a step throws is an error of the step's text at its line, then its definition, the value its cause, no frame to add", async () => {
  const from = await outcome([
    call("Given", 1, "a cart", throws("no cart")),
    call("Given", 2, "a card", passes),
  ]);
  expect(from).toEqual({ failures: [{ value: expect.any(Error) }] });
  const error = onlyError(from);
  expect(error.stack).toBe(
    "Error: Given a cart\n    at /project/features/cart.feature:4:5\n    at /project/features/steps.ts:1:1",
  );
  expect(error.cause).toBe("no cart");
});

test("a value a step's hook or transformer throws is an error named after it, at the step's line, then its definition", async () => {
  const card = call("Given", 2, "a card", passes);
  const cart = call("Given", 1, "a cart", passes);
  const cases: [string, SupportCall[]][] = [
    ["BeforeStep", [call("BeforeStep", 7, throws("boom")), cart, card]],
    ["AfterStep", [call("AfterStep", 7, throws("boom")), cart, card]],
    [
      "{item}",
      [
        call("defineParameterType", 7, {
          name: "item",
          regexp: /cart/,
          transformer: throws("boom"),
        }),
        call("Given", 1, "a {item}", passes),
        card,
      ],
    ],
  ];
  for (const [name, calls] of cases) {
    const error = onlyError(await outcome(calls));
    expect(error.stack).toBe(
      `Error: ${name}\n    at /project/features/cart.feature:4:5\n    at /project/features/steps.ts:7:1`,
    );
    expect(error.cause).toBe("boom");
  }
});

test("a value a maker throws is an error named after it, at its call", async () => {
  const world = onlyError(
    await outcome([call("makeWorld", 7, throws("no page"))]),
  );
  expect(world.stack).toBe(
    "Error: world\n    at /project/features/steps.ts:7:1",
  );
  expect(world.cause).toBe("no page");
  const runtime = runtimeOf([call("makeContext", 7, throws("no database"))]);
  const context = onlyError(
    outcomeOf(await runtime.beforeAll(), undefined, scenario),
  );
  expect(context.stack).toBe(
    "Error: context\n    at /project/features/steps.ts:7:1",
  );
  expect(context.cause).toBe("no database");
});

test("a hook's error is the failure alone: its own frames are the hook's", async () => {
  const error = new Error("no session");
  expect(
    await outcome([
      call("Before", 9, () => {
        throw error;
      }),
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", passes),
    ]),
  ).toEqual({ failures: [{ value: error }] });
});

test("a value a hook throws is an error of the hook's name at its definition: its call's recorded frame, else its place", async () => {
  const calls = [
    cucumberCall("Before", 9, { name: "login" }, throws("no session")),
    call("Given", 1, "a cart", passes),
    call("Given", 2, "a card", passes),
  ];
  const recorded = onlyError(
    await outcome(
      calls,
      {},
      {
        ...scenario,
        callFrames: new Map([
          [`${supportFile}:9`, "    at /project/features/steps.ts:9:7"],
        ]),
      },
    ),
  );
  expect(recorded.stack).toBe(
    "Error: Before (login)\n    at /project/features/steps.ts:9:7",
  );
  expect(recorded.cause).toBe("no session");
  expect(onlyError(await outcome(calls)).stack).toBe(
    "Error: Before (login)\n    at /project/features/steps.ts:9:1",
  );
});

test("a definition outside the project's root keeps its own path", async () => {
  const outside = {
    ...call("Before", 3, throws("no session")),
    location: { uri: "/packages/steps/index.ts", line: 3, column: 1 },
  };
  const from = await outcome([
    outside,
    call("Given", 1, "a cart", passes),
    call("Given", 2, "a card", passes),
  ]);
  expect(onlyError(from).stack).toBe(
    "Error: Before\n    at /packages/steps/index.ts:3:1",
  );
});

test("an undefined step fails its test with one error at its line: its text, then the summary", async () => {
  const error = onlyError(await outcome([call("Given", 1, "a cart", passes)]));
  expect(error.message).toBe(
    [
      "And a card",
      "",
      "Undefined steps:",
      "  And a card",
      "",
      "You can implement missing steps with the snippets below:",
      "",
      'Given("a card", ({ world, scenario }) => {',
      "  // Write code here that turns the phrase above into concrete actions",
      "  return scenario.pending();",
      "});",
    ].join("\n"),
  );
  expect(error.stack).toBe(
    `Error: ${error.message}\n    at /project/features/cart.feature:5:5`,
  );
});

test("a pending step fails its test at its line, and without `strict` skips it, its note the step", async () => {
  const calls = [
    call("Given", 1, "a cart", leavesPending),
    call("Given", 2, "a card", passes),
  ];
  const error = onlyError(await outcome(calls));
  expect(error.message).toBe(
    "Given a cart\n\nPending steps:\n  Given a cart # features/steps.ts:1",
  );
  expect(error.stack).toBe(
    `Error: ${error.message}\n    at /project/features/cart.feature:4:5`,
  );
  expect(await outcome(calls, { strict: false })).toEqual({
    skip: "pending step: Given a cart",
  });
});

test("a pending hook fails its test at its definition", async () => {
  const error = onlyError(
    await outcome([
      call("Before", 9, leavesPending),
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", passes),
    ]),
  );
  expect(error.message).toBe(
    "Before\n\nPending steps:\n  Before # features/steps.ts:9",
  );
  expect(error.stack).toBe(
    `Error: ${error.message}\n    at /project/features/steps.ts:9:1`,
  );
});

test("a skipped step or hook skips its test, its note the first one", async () => {
  expect(
    await outcome([
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", skips),
    ]),
  ).toEqual({ skip: "skipped step: And a card" });
  expect(
    await outcome([
      call("Before", 9, skips),
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", passes),
    ]),
  ).toEqual({ skip: "skipped hook: Before" });
});

test("what a step throws once it skipped, was pending or was cancelled isn't shown; a hook's error after it is, alone", async () => {
  const card = call("Given", 2, "a card", passes);
  const stopped = (method: "skip" | "pending") =>
    call("Given", 1, "a cart", ({ scenario: own }: UserScenario) => {
      try {
        own[method]("why");
      } finally {
        throw new Error("its own");
      }
    });
  const cancelled = new AbortController();
  const cancels = call("Given", 1, "a cart", async () => {
    await Promise.resolve();
    cancelled.abort(new Error("cancelled"));
    throw new Error("its own");
  });
  const { signal } = cancelled;
  expect(await outcome([stopped("skip"), card])).toEqual({
    skip: "skipped step: Given a cart (why)",
  });
  expect(await outcome([stopped("pending"), card], { strict: false })).toEqual({
    skip: "pending step: Given a cart (why)",
  });
  expect(
    outcomeOf(
      await scenarioRun(feature, [cancels, card], {}, { signal }),
      scenario,
    ),
  ).toEqual({
    cancelled: true,
  });
  const error = new Error("can't delete the database");
  const failing = (kind: string) =>
    call(kind, 9, () => {
      throw error;
    });
  for (const kind of ["AfterStep", "After"]) {
    expect(await outcome([stopped("skip"), card, failing(kind)])).toMatchObject(
      {
        failures: [{ value: error }],
      },
    );
  }
});

test("a reason: in a skipped test's note, and under a pending step in the summary", async () => {
  const card = call("Given", 2, "a card", passes);
  const saying = (method: "skip" | "pending", reason: string) =>
    call("Given", 1, "a cart", ({ scenario: own }: UserScenario) =>
      own[method](reason),
    );
  expect(await outcome([saying("skip", "no stock"), card])).toEqual({
    skip: "skipped step: Given a cart (no stock)",
  });
  const pending = [saying("pending", "next week"), card];
  expect(await outcome(pending, { strict: false })).toEqual({
    skip: "pending step: Given a cart (next week)",
  });
  expect(onlyError(await outcome(pending)).message).toBe(
    "Given a cart\n\nPending steps:\n  Given a cart # features/steps.ts:1\n      next week",
  );
});

test("a dry run skips its test, its note the first step", async () => {
  expect(
    await outcome(
      [call("Given", 1, "a cart", passes), call("Given", 2, "a card", passes)],
      { dryRun: true },
    ),
  ).toEqual({ skip: "skipped step: Given a cart" });
});

test("a run with failures of its own has those alone: no error for its pending or undefined steps", async () => {
  const error = new Error("no receipt");
  expect(
    await outcome([
      call("After", 8, () => {
        throw error;
      }),
      call("Given", 1, "a cart", leavesPending),
    ]),
  ).toEqual({ failures: [{ value: error }] });
});

test("a BeforeAll run's failure: an error as it is, a value an error of its own, the value its cause", async () => {
  const beforeAll = async (thrown: unknown) =>
    outcomeOf(
      await runtimeOf([call("BeforeAll", 1, throws(thrown))]).beforeAll(),
    );
  const error = new Error("no server");
  expect(await beforeAll(error)).toEqual({ failures: [{ value: error }] });
  expect(onlyError(await beforeAll("no database")).cause).toBe("no database");
});

test("a value a BeforeAll or AfterAll hook throws is an error of the hook's name at its definition", async () => {
  const runtime = runtimeOf([
    call("BeforeAll", 7, throws("no database")),
    cucumberCall("AfterAll", 8, { name: "stop" }, throws("still busy")),
  ]);
  const stackOf = (run: Parameters<typeof outcomeOf>[0]) =>
    onlyError(outcomeOf(run, undefined, scenario)).stack;
  expect(stackOf(await runtime.beforeAll())).toBe(
    "Error: BeforeAll\n    at /project/features/steps.ts:7:1",
  );
  expect(stackOf(await runtime.afterAll())).toBe(
    "Error: AfterAll (stop)\n    at /project/features/steps.ts:8:1",
  );
});

test("a summary that fails is the plugin's error asking to report it, at the same line, the failure its cause", async () => {
  const ran = await scenarioRun(feature, [call("Given", 1, "a cart", passes)]);
  const broken = new Error("broken");
  const withBrokenSummary: ScenarioRun = {
    ...ran,
    query: {
      ...ran.query,
      testStepResults: () => {
        throw broken;
      },
    },
  };
  const error = onlyError(outcomeOf(withBrokenSummary, scenario));
  expect(error.stack).toBe(
    [
      'Error: [@lotun/vitest-cucumber] cucumber\'s summary of "And a card" failed (a bug in @lotun/vitest-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)',
      "    at /project/features/cart.feature:5:5",
    ].join("\n"),
  );
  expect(error.cause).toBe(broken);
});

test("shownFailure: an error as it is, a value an error of the step's text at its frames", () => {
  const error = new Error("no card");
  expect(shownFailure(error, { text: "Given a card" })).toBe(error);
  const made = shownFailure(42, {
    text: "Given a card",
    frames: [{ file: "/project/features/cart.feature", line: 5, column: 5 }],
  }) as Error;
  expect(made.stack).toBe(
    "Error: Given a card\n    at /project/features/cart.feature:5:5",
  );
  expect(made.cause).toBe(42);
});
