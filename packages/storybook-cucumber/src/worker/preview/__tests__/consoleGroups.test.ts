import { STORY_RENDER_PHASE_CHANGED } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  groupedFailure,
  membersLogged,
  withoutCycles,
} from "../consoleGroups.ts";

/** Storybook's channel as the page has it (`addons.getChannel()`'s): its listeners, by event. */
const listeners = new Map<string, Set<(payload: unknown) => void>>();
addons.setChannel({
  on: (event: string, listener: (payload: unknown) => void) => {
    const each = listeners.get(event) ?? new Set();
    each.add(listener);
    listeners.set(event, each);
  },
  off: (event: string, listener: (payload: unknown) => void) => {
    listeners.get(event)?.delete(listener);
  },
} as unknown as Parameters<typeof addons.setChannel>[0]);

/** Storybook's story `storyId` going to `newPhase`. */
const phase = (storyId: string, newPhase: string) => {
  for (const listener of [
    ...(listeners.get(STORY_RENDER_PHASE_CHANGED) ?? []),
  ]) {
    listener({ storyId, newPhase });
  }
};

/** What the console got, in order: a group's label, an error, a group's end. */
let logged: unknown[][];

beforeEach(() => {
  logged = [];
  listeners.clear();
  vi.spyOn(console, "group").mockImplementation((label: unknown) => {
    logged.push(["group", label]);
  });
  vi.spyOn(console, "groupEnd").mockImplementation(() => {
    logged.push(["end"]);
  });
  vi.spyOn(console, "error").mockImplementation((value: unknown) => {
    logged.push(["error", value]);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A story as Storybook gives its play: `false` its default (its own annotations'). */
const story = {
  id: "cart--paying",
  parameters: { throwPlayFunctionExceptions: false },
};

test("a failure: its scenario's group opened as the play throws, closed at Storybook's next phase, Storybook's log of the error in it", () => {
  const error = new Error("boom");
  expect(groupedFailure(error, "Scenario: Paying", story)).toBe(error);
  expect(logged).toEqual([["group", "Scenario: Paying"]]);
  console.error(error); // Storybook's own log
  phase(story.id, "errored");
  expect(logged).toHaveLength(2);
  phase(story.id, "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", error],
    ["end"],
  ]);
  phase(story.id, "finished");
  expect(logged).toHaveLength(3);
});

test("the next render's phase closes it too (the story torn down as it failed)", () => {
  groupedFailure(new Error("boom"), "Scenario: Paying", story);
  phase("cart--checking-out", "loading");
  expect(logged.at(-1)).toEqual(["end"]);
});

test("an AggregateError: its members after Storybook's log, each its own entry", () => {
  const first = new Error("first");
  const second = new Error("second");
  const error = new AggregateError([first, second], "two failed");
  groupedFailure(error, "Scenario: Paying", story);
  phase(story.id, "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", first],
    ["error", second],
    ["end"],
  ]);
});

test("a member that's an AggregateError: its own group's label, its members in it; a member's cause that's one: a group labelled by its header", () => {
  const inner = new Error("inner");
  const nested = new AggregateError([inner], "nested");
  const refused = Object.assign(
    new AggregateError([new Error("refused")], ""),
    { code: "ECONNREFUSED" },
  );
  const fetchFailed = new TypeError("fetch failed", { cause: refused });
  groupedFailure(
    new AggregateError([nested, fetchFailed], "top"),
    "Scenario: Paying",
    story,
  );
  phase(story.id, "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["group", nested],
    ["error", inner],
    ["end"],
    ["error", fetchFailed],
    ["group", "AggregateError: [ECONNREFUSED]"],
    ["error", refused.errors[0]],
    ["end"],
    ["end"],
  ]);
});

test("a member that's its ancestor: its header and `[Circular]`; an error in two branches logged in both", () => {
  const shared = new Error("shared");
  const error = new AggregateError([shared], "top");
  error.errors.push(error, new AggregateError([shared], "other"));
  groupedFailure(error, "Scenario: Paying", story);
  phase(story.id, "completing");
  expect(logged).toEqual([
    ["group", "Scenario: Paying"],
    ["error", shared],
    ["error", "AggregateError: top [Circular]"],
    ["group", error.errors[2]],
    ["error", shared],
    ["end"],
    ["end"],
  ]);
});

test("Storybook logs nothing (it rethrows the error at the `silent` log level): nothing logged, the error thrown as it is", () => {
  vi.stubGlobal("LOGLEVEL", "silent");
  const error = new Error("boom", { cause: undefined });
  Reflect.set(error, "cause", error);
  const rethrown = {
    ...story,
    parameters: { throwPlayFunctionExceptions: true },
  };
  expect(groupedFailure(error, "Scenario: Paying", rethrown)).toBe(error);
  expect(logged).toEqual([]);
  expect(listeners.get(STORY_RENDER_PHASE_CHANGED)?.size ?? 0).toBe(0);
  // Its default (`false`): Storybook's `console.error`, whatever the log level.
  groupedFailure(error, "Scenario: Paying", story);
  expect(logged).toEqual([["group", "Scenario: Paying"]]);
});

test("a cause chain that repeats: what's thrown a copy down to the repeat, each error's name, message and stack, the repeat its header and `[Circular]`", () => {
  const first = new TypeError("first");
  const second = new Error("second", { cause: first });
  first.cause = second;
  const copy = withoutCycles(first) as Error;
  expect(copy).not.toBe(first);
  expect(copy).toBeInstanceOf(Error);
  expect([copy.name, copy.message, copy.stack]).toEqual([
    "TypeError",
    "first",
    first.stack,
  ]);
  const cause = copy.cause as Error;
  expect([cause.name, cause.message, cause.stack]).toEqual([
    "Error",
    "second",
    second.stack,
  ]);
  const circular = cause.cause as Error;
  expect([circular.name, circular.message, circular.stack]).toEqual([
    "TypeError",
    "first [Circular]",
    "TypeError: first [Circular]",
  ]);
  expect(Object.hasOwn(circular, "cause")).toBe(false);
  // The originals untouched.
  expect([first.cause, second.cause]).toEqual([second, first]);
});

test("a chain that ends, or no error: the value as it is; a repeat without a message `[Circular]`", () => {
  const error = new Error("outer", { cause: new Error("inner") });
  expect(withoutCycles(error)).toBe(error);
  expect(withoutCycles("boom")).toBe("boom");
  const bare = new Error();
  bare.cause = bare;
  const circular = (withoutCycles(bare) as Error).cause as Error;
  expect([circular.message, circular.stack]).toEqual([
    "[Circular]",
    "Error [Circular]",
  ]);
});

test("what's thrown and each member logged have their cause chains cut", () => {
  const member = new Error("member");
  member.cause = member;
  const error = new Error("boom");
  error.cause = error;
  const thrown = groupedFailure(
    new AggregateError([member], "top", { cause: error }),
    "Scenario: Paying",
    story,
  ) as AggregateError;
  expect((thrown.cause as Error).cause).toMatchObject({
    message: "boom [Circular]",
  });
  phase(story.id, "completing");
  const [, [, loggedMember]] = logged as [unknown, [string, Error]];
  expect(loggedMember).not.toBe(member);
  expect(loggedMember.cause).toMatchObject({
    message: "member [Circular]",
  });
});

test("AfterAll's failure (no story): its members logged as it's thrown, the top AggregateError's in a group of its own", () => {
  const first = new Error("first");
  const error = new AggregateError([first], "AfterAll failed with 1 errors");
  expect(membersLogged(error)).toBe(error);
  expect(logged).toEqual([
    ["group", "AggregateError: AfterAll failed with 1 errors"],
    ["error", first],
    ["end"],
  ]);
  expect(membersLogged(new Error("boom"))).toBeInstanceOf(Error);
  expect(logged).toHaveLength(3);
});
