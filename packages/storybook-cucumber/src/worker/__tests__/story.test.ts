import { expect, test, vi } from "vitest";
import {
  aroundStep as around,
  currentStory,
  failedStep,
  runStory,
  type StoryContextLike,
  storyNote,
} from "../story.ts";

/** What `body` gives, run by the page's runner as a story with `context` plays. */
const inStory = async <T>(
  context: StoryContextLike,
  body: () => Promise<T>,
): Promise<T> => {
  let result: { value: T } | undefined;
  await runStory(context, async () => {
    result = { value: await body() };
  });
  if (!result) {
    throw new Error("the scenario didn't run");
  }
  return result.value;
};

const failure = new Error("boom");
const failed = { error: failure, failure: { value: failure } };
const passed = { result: "done", failure: undefined };

test("no story running: a step's code runs as it is, its outcome given back, a failed one too", async () => {
  expect(await around("Given a step", () => Promise.resolve(passed))).toBe(
    passed,
  );
  expect(await around("Given a step", () => Promise.resolve(failed))).toBe(
    failed,
  );
});

test("a story whose context has no `step`: the same", async () => {
  expect(
    await inStory({}, () =>
      around("Given a step", () => Promise.resolve(failed)),
    ),
  ).toBe(failed);
});

test("a step of the running story: Storybook's `step` gets the Gherkin step's label and runs the code inside it; the outcome is kept outside it (Storybook's gives nothing back)", async () => {
  const step = vi.fn(async (_label: string, play: () => Promise<void>) => {
    await play();
  });
  expect(
    await inStory({ step }, () =>
      around("Given a step", () => Promise.resolve(passed)),
    ),
  ).toBe(passed);
  expect(step).toHaveBeenCalledExactlyOnceWith(
    "Given a step",
    expect.any(Function),
  );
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

test("its code failed with an AssertionError: the story's step gets a copy, which Storybook reads as the error (its name, message, stack, values and a nested call's `callId`, non-enumerable), no cause; the outcome is still the runtime's, not thrown", async () => {
  const seen: Seen[] = [];
  const assertion = thrownBy(() => {
    expect(new Set([1])).toEqual(new Set([2]));
  });
  Object.defineProperty(assertion, "callId", { value: "story--1-toEqual" });
  assertion.cause = new Error("why");
  const failedAssertion = { failure: { value: assertion } };
  expect(
    await inStory({ step: instrumentedStep(seen) }, () =>
      around("Then the sets are equal", () => Promise.resolve(failedAssertion)),
    ),
  ).toBe(failedAssertion);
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
  await inStory({ step: instrumentedStep(seen) }, () =>
    around("Then it adds up", () =>
      Promise.resolve({ failure: { value: assertion } }),
    ),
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
  await inStory({ step: instrumentedStep(seen) }, () =>
    around("When it loads", () =>
      Promise.resolve({ failure: { value: aborted } }),
    ),
  );
  expect(seen).toHaveLength(1);
  expect(seen[0]?.error).toBe(aborted);
});

test("its code threw what isn't an error: the story's step gets the error the plugin shows (the step's text, the value its cause), the outcome still the value", async () => {
  const thrown: unknown[] = [];
  const step = async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      thrown.push(error);
      throw error;
    }
  };
  const failedWith = { error: "boom", failure: { value: "boom" } };
  expect(
    await inStory({ step }, () =>
      around("When it throws a string", () => Promise.resolve(failedWith)),
    ),
  ).toBe(failedWith);
  expect(thrown).toHaveLength(1);
  expect(thrown[0]).toBeInstanceOf(Error);
  expect(thrown[0]).toMatchObject({
    message: "When it throws a string",
    cause: "boom",
  });
});

test("Storybook's `step` failing before the code ran: its own error thrown, there's no outcome to give", async () => {
  const code = vi.fn(() => Promise.resolve(passed));
  const step = () => Promise.reject(new Error("no step for you"));
  await expect(
    inStory({ step }, () => around("Given a step", code)),
  ).rejects.toThrow("no step for you");
  expect(code).not.toHaveBeenCalled();
});

test("once the story ended, nothing is a step of it", async () => {
  const step = vi.fn(async (_label: string, play: () => Promise<void>) => {
    await play();
  });
  await inStory({ step }, () => Promise.resolve());
  await around("Given a step", () => Promise.resolve(passed));
  expect(step).not.toHaveBeenCalled();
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

test("a story played while another plays (an HMR update re-renders it mid-play): it runs once the other ended, its own story the running one", async () => {
  const runs: string[] = [];
  let end: () => void = () => undefined;
  const first: StoryContextLike = {};
  const second: StoryContextLike = {};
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

test("a play superseded as it waits in the step debugger (an HMR update re-renders it, Storybook drops the paused step's resolver): its step's code runs then, outside the story's steps, the rest too, and the new play runs once it ended", async () => {
  const runs: string[] = [];
  // The first play's `step` never settles (paused, its resolver dropped).
  const paused = vi.fn(() => new Promise<void>(() => undefined));
  const first: StoryContextLike = { step: paused };
  const steps: string[] = [];
  const second: StoryContextLike = {
    step: async (label, play) => {
      steps.push(label);
      await play();
    },
  };
  const run = async () => {
    const story = currentStory() === first ? "first" : "second";
    for (const label of ["Given a step", "Then another"]) {
      await around(label, () => {
        runs.push(`${story}: ${label}`);
        return Promise.resolve(passed);
      });
    }
    await storyNote("a note");
  };
  const playingFirst = runStory(first, run);
  await vi.waitFor(() => expect(paused).toHaveBeenCalledTimes(1));
  expect(runs).toEqual([]);
  const playingSecond = runStory(second, run);
  await playingFirst;
  await playingSecond;
  expect(runs).toEqual([
    "first: Given a step",
    "first: Then another",
    "second: Given a step",
    "second: Then another",
  ]);
  // The first play's other steps and its note weren't its story's steps; the second's were.
  expect(paused).toHaveBeenCalledTimes(1);
  expect(steps).toEqual(["Given a step", "Then another", "a note"]);
});

test("a play superseded as its step's code runs: the code's own run awaited, not run again", async () => {
  let end: () => void = () => undefined;
  const code = vi.fn(
    () =>
      new Promise<typeof passed>((resolve) => {
        end = () => {
          resolve(passed);
        };
      }),
  );
  const first: StoryContextLike = {
    step: async (_label, play) => {
      await play();
    },
  };
  const run = async () => {
    if (currentStory() === first) {
      expect(await around("Given a step", code)).toBe(passed);
    }
  };
  const playingFirst = runStory(first, run);
  await vi.waitFor(() => expect(code).toHaveBeenCalledTimes(1));
  const playingSecond = runStory({}, run);
  end();
  await playingFirst;
  await playingSecond;
  expect(code).toHaveBeenCalledTimes(1);
});

test("a play superseded as it waits for the one playing (a second update mid-play): it never runs, the newest runs once the one playing ended", async () => {
  const ran: string[] = [];
  let end: () => void = () => undefined;
  const playingFirst = runStory(
    {},
    () =>
      new Promise<void>((resolve) => {
        ran.push("first");
        end = resolve;
      }),
  );
  await vi.waitFor(() => expect(ran).toEqual(["first"]));
  const waiting = runStory({}, () => {
    ran.push("second");
    return Promise.resolve();
  });
  const newest: StoryContextLike = {};
  const playingNewest = runStory(newest, () => {
    ran.push(currentStory() === newest ? "newest" : "another's");
    return Promise.resolve();
  });
  end();
  await Promise.all([playingFirst, waiting, playingNewest]);
  expect(ran).toEqual(["first", "newest"]);
  expect(currentStory()).toBeUndefined();
});
