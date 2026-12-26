import type {
  Around,
  ScenarioInfo,
} from "@lotun/vitest-cucumber/internal/platform";
import { expect, test, vi } from "vitest";
import {
  currentStory,
  failedStep,
  runStory,
  type StoryContextLike,
  storyNote,
} from "../story.ts";

/** A story's context: Storybook's never-aborted signal, and `more`. */
const storyContext = (
  more: Partial<StoryContextLike> = {},
): StoryContextLike => ({
  abortSignal: new AbortController().signal,
  ...more,
});

/**
 * What `body` gives, run by the page's runner as a story whose context has `more` plays, given the
 * play's `around`.
 */
const inStory = async <T>(
  more: Partial<StoryContextLike>,
  body: (around: Around<ScenarioInfo>) => Promise<T>,
): Promise<T> => {
  let result: { value: T } | undefined;
  await runStory(storyContext(more), async (around) => {
    result = { value: await body(around) };
  });
  if (!result) {
    throw new Error("the scenario didn't run");
  }
  return result.value;
};

/** What the runtime tells `around` of a step: its kind and text (all `around` reads). */
const info = (text: string) => ({ kind: "Step", text }) as ScenarioInfo;

/** The runtime's `run` of a step's code that passed. */
const passing = () => vi.fn(() => Promise.resolve());
/** The runtime's `run` of a step's code that failed with `value` (rejected with it as it is). */
const failingWith = (value: unknown) => vi.fn(() => Promise.reject(value));

const failure = new Error("boom");

test("a story whose context has no `step`: a step's code runs as it is, its failure rejected", async () => {
  await expect(
    inStory({}, (around) => around(info("Given a step"), passing())),
  ).resolves.toBeUndefined();
  await expect(
    inStory({}, (around) => around(info("Given a step"), failingWith(failure))),
  ).rejects.toBe(failure);
});

test("a step of the running story: Storybook's `step` gets the Gherkin step's text and runs the code inside it", async () => {
  const step = vi.fn(async (_label: string, play: () => Promise<void>) => {
    await play();
  });
  const run = passing();
  await inStory({ step }, (around) => around(info("Given a step"), run));
  expect(step).toHaveBeenCalledExactlyOnceWith(
    "Given a step",
    expect.any(Function),
  );
  expect(run).toHaveBeenCalledTimes(1);
});

/** What `code` throws (a real chai `AssertionError`, from Vitest's `expect`). */
const thrownBy = (code: () => void): Error => {
  try {
    code();
  } catch (error) {
    return error as Error;
  }
  throw new Error("nothing was thrown");
};

/** What Storybook's instrumenter reads of an error a step throws (the Interactions panel's row). */
interface Seen {
  error: Error;
  name: string;
  message: string;
  stack: string | undefined;
  callId: unknown;
  actual: unknown;
  cause: unknown;
}

/**
 * A story's `step` as Storybook's instrumenter handles an error its play throws: what it reads of
 * it (`seen`), then, an `AssertionError` only, what `processError` writes on it and its cause (its
 * diff and its values as text, its cause's too, its cause replaced by a copy).
 */
const instrumentedStep =
  (seen: Seen[]) => async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      if (error instanceof Error) {
        seen.push({
          error,
          name: error.name,
          message: error.message,
          stack: error.stack,
          callId: Reflect.get(error, "callId"),
          actual: Reflect.get(error, "actual"),
          cause: error.cause,
        });
        if (error.name === "AssertionError") {
          const cause: unknown = error.cause;
          if (typeof cause === "object" && cause !== null) {
            Object.assign(cause, { diff: "cause's text diff", actual: "text" });
          }
          Object.assign(error, {
            diff: 'Expected: "3"',
            expected: "3",
            actual: "2",
            cause: { message: "a copy" },
          });
        }
      }
      throw error;
    }
  };

/** `each`'s own properties, all of them. */
const ownOf = (each: object) => ({
  descriptors: Object.getOwnPropertyDescriptors(each),
  keys: Reflect.ownKeys(each),
});

test("its code failed with an AssertionError: the story's step gets a copy, which Storybook reads as the error (its name, message, stack, values and a nested call's `callId`, non-enumerable), no cause; the around resolves (the runtime keeps the code's failure)", async () => {
  const seen: Seen[] = [];
  const assertion = thrownBy(() => {
    expect(new Set([1])).toEqual(new Set([2]));
  });
  Object.defineProperty(assertion, "callId", { value: "story--1-toEqual" });
  assertion.cause = new Error("why");
  await expect(
    inStory({ step: instrumentedStep(seen) }, (around) =>
      around(info("Then the sets are equal"), failingWith(assertion)),
    ),
  ).resolves.toBeUndefined();
  expect(seen).toHaveLength(1);
  const [copy] = seen;
  expect(copy?.error).not.toBe(assertion);
  expect(copy?.error).toBeInstanceOf(Error);
  expect(copy).toMatchObject({
    name: "AssertionError",
    message: assertion.message,
    stack: assertion.stack,
    callId: "story--1-toEqual",
    actual: Reflect.get(assertion, "actual"),
    cause: undefined,
  });
});

test("whatever Storybook's step writes is on the copy: the error and its causes as its code threw them (a diff Storybook's `expect` made kept, its values the originals)", async () => {
  const seen: Seen[] = [];
  const actual = new Set([2]);
  const cause = Object.assign(new Error("the cart's total"), {
    name: "AssertionError",
    actual,
    expected: new Set([3]),
    showDiff: true,
  });
  const assertion = Object.assign(new Error("expected 2 to be 3", { cause }), {
    name: "AssertionError",
    actual: "2",
    expected: "3",
    showDiff: true,
    diff: "- 3\n+ 2",
  });
  const [errorBefore, causeBefore] = [ownOf(assertion), ownOf(cause)];
  await inStory({ step: instrumentedStep(seen) }, (around) =>
    around(info("Then it adds up"), failingWith(assertion)),
  );
  expect(seen).toHaveLength(1);
  expect(ownOf(assertion)).toEqual(errorBefore);
  expect(ownOf(cause)).toEqual(causeBefore);
  expect(assertion.cause).toBe(cause);
  expect(cause.actual).toBe(actual);
});

test("its code failed with another error: the story's step gets the error itself (Storybook only reads it; a copy could break it, a `DOMException`'s getters work only on the error)", async () => {
  const seen: Seen[] = [];
  const aborted = new DOMException("the fetch was aborted", "AbortError");
  await inStory({ step: instrumentedStep(seen) }, (around) =>
    around(info("When it loads"), failingWith(aborted)),
  );
  expect(seen).toHaveLength(1);
  expect(seen[0]?.error).toBe(aborted);
});

test("its code threw what isn't an error: the story's step gets the error the plugin shows (the step's text, the value its cause)", async () => {
  const thrown: unknown[] = [];
  const step = async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      thrown.push(error);
      throw error;
    }
  };
  await inStory({ step }, (around) =>
    around(info("When it throws a string"), failingWith("boom")),
  );
  expect(thrown).toHaveLength(1);
  expect(thrown[0]).toBeInstanceOf(Error);
  expect(thrown[0]).toMatchObject({
    message: "When it throws a string",
    cause: "boom",
  });
});

test("Storybook's `step` failing before the code ran: its own error thrown (the step's failure), the code never run", async () => {
  const code = passing();
  const step = () => Promise.reject(new Error("no step for you"));
  await expect(
    inStory({ step }, (around) => around(info("Given a step"), code)),
  ).rejects.toThrow("no step for you");
  expect(code).not.toHaveBeenCalled();
});

test("a hook's code runs as it is: only a Gherkin step is a step of the story", async () => {
  const step = vi.fn();
  const run = passing();
  await inStory({ step }, (around) =>
    around({ kind: "Before" } as ScenarioInfo, run),
  );
  expect(run).toHaveBeenCalledTimes(1);
  expect(step).not.toHaveBeenCalled();
});

test("once the story ended, nothing is a step of it: its play's around runs the code as it is", async () => {
  const step = vi.fn(async (_label: string, play: () => Promise<void>) => {
    await play();
  });
  const around = await inStory({ step }, (playAround) =>
    Promise.resolve(playAround),
  );
  const run = passing();
  await around(info("Given a step"), run);
  expect(step).not.toHaveBeenCalled();
  expect(run).toHaveBeenCalledTimes(1);
});

test("a failed step of the running story: Storybook's `step` gets its label and its error (a failure outside the scenario's steps: BeforeAll's), an AssertionError as a copy, the error untouched; no story running: nothing", async () => {
  const seen: Seen[] = [];
  const step = vi.fn(instrumentedStep(seen));
  const error = Object.assign(new Error("no database"), {
    name: "AssertionError",
  });
  const before = ownOf(error);
  await inStory({ step }, () => failedStep("BeforeAll", error));
  expect(step).toHaveBeenCalledExactlyOnceWith(
    "BeforeAll",
    expect.any(Function),
  );
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({
    name: "AssertionError",
    message: "no database",
    stack: error.stack,
  });
  expect(ownOf(error)).toEqual(before);
  await expect(failedStep("BeforeAll", error)).resolves.toBeUndefined();
});

test("a note is an empty step of the running story, done once Storybook's `step` is (its step debugger waits for the user), its error thrown", async () => {
  let go: () => void = () => undefined;
  const labels: string[] = [];
  const step = vi.fn(async (label: string, play: () => Promise<void>) => {
    await new Promise<void>((resolve) => {
      go = resolve;
    });
    labels.push(label);
    await play();
  });
  const done = vi.fn();
  const noted = inStory({ step }, () => storyNote("Skipped").then(done));
  await vi.waitFor(() => expect(step).toHaveBeenCalledTimes(1));
  expect(done).not.toHaveBeenCalled();
  go();
  await noted;
  expect(done).toHaveBeenCalledTimes(1);
  expect(labels).toEqual(["Skipped"]);
  const failing = vi.fn(() => {
    throw new Error("This function ran after the play function completed.");
  });
  await expect(
    inStory({ step: failing }, () => storyNote("Skipped")),
  ).rejects.toThrow("after the play function completed");
  await expect(storyNote("no story")).resolves.toBeUndefined();
});

test("a story played while another plays (a docs page playing several): it runs once the other ended, its own story the running one", async () => {
  const runs: string[] = [];
  let end: () => void = () => undefined;
  const first = storyContext();
  const second = storyContext();
  const run = async () => {
    const story = currentStory() === first ? "first" : "second";
    runs.push(`${story} starts`);
    if (story === "first") {
      await new Promise<void>((resolve) => {
        end = resolve;
      });
    }
    runs.push(
      `${story} ends, its story ${currentStory() === first ? "first" : "second"}`,
    );
    if (story === "first") {
      throw new Error("the first failed");
    }
  };
  const playingFirst = runStory(first, run);
  const playingSecond = runStory(second, run);
  await Promise.resolve();
  expect(runs).toEqual(["first starts"]);
  end();
  await expect(playingFirst).rejects.toThrow("the first failed");
  await playingSecond;
  expect(runs).toEqual([
    "first starts",
    "first ends, its story first",
    "second starts",
    "second ends, its story second",
  ]);
  expect(currentStory()).toBeUndefined();
});

test("a story left as it plays: nothing is a step of it after (its step debugger would wait for nobody)", async () => {
  const labels: string[] = [];
  const left = new AbortController();
  const code = passing();
  await inStory(
    {
      abortSignal: left.signal,
      step: async (label, play) => {
        labels.push(label);
        await play();
      },
    },
    async (around) => {
      await around(info("Given a step"), passing());
      left.abort();
      await around(info("Then another"), code);
      await storyNote("a note");
    },
  );
  expect(labels).toEqual(["Given a step"]);
  expect(code).toHaveBeenCalledTimes(1);
});

test("a story left as it waits for the one playing: it never plays, the next one does", async () => {
  const ran: string[] = [];
  let end: () => void = () => undefined;
  const playingFirst = runStory(
    storyContext(),
    () =>
      new Promise<void>((resolve) => {
        ran.push("first");
        end = resolve;
      }),
  );
  await vi.waitFor(() => expect(ran).toEqual(["first"]));
  const left = new AbortController();
  const play = (name: string) => () => {
    ran.push(name);
    return Promise.resolve();
  };
  const waiting = runStory(
    storyContext({ abortSignal: left.signal }),
    play("left"),
  );
  const next = runStory(storyContext(), play("next"));
  left.abort();
  end();
  await Promise.all([playingFirst, waiting, next]);
  expect(ran).toEqual(["first", "next"]);
  expect(currentStory()).toBeUndefined();
});
