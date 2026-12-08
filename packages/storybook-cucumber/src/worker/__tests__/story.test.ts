import { diffOf } from "@lotun/vitest-cucumber/internal/platform";
import { stripVTControlCharacters } from "node:util";
import { expect, test, vi } from "vitest";
import { storybookExpressionOf as expressionOf } from "../../utils/storybookPlaceholders.ts";
import {
  aroundStep as around,
  currentStory,
  runStory,
  type StoryContextLike,
  storyNote,
} from "../story.ts";

test("a Storybook page's steps: their placeholders as `{string}`, the rest as written", () => {
  expect(expressionOf("the {storybook:story} story")).toBe(
    "the {string} story",
  );
  expect(expressionOf("the unmounted {storybook:storyUnmounted} story")).toBe(
    "the unmounted {string} story",
  );
  expect(
    expressionOf("the stories of {storybook:storiesFile} with {int}"),
  ).toBe("the stories of {string} with {int}");
  expect(expressionOf("the {storybook:other} {word}")).toBe(
    "the {storybook:other} {word}",
  );
});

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

test("its code failed: the story's step gets its copy as an `Error` (its name, message, stack), not the error itself (Storybook writes on what it gets: a nested step's `callId`), and the outcome is still the runtime's, not thrown", async () => {
  const thrown: unknown[] = [];
  const step = async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      thrown.push(error);
      throw error;
    }
  };
  expect(
    await inStory({ step }, () =>
      around("When it fails", () => Promise.resolve(failed)),
    ),
  ).toBe(failed);
  const [standIn] = thrown as Error[];
  expect(standIn).not.toBe(failure);
  expect(standIn).toBeInstanceOf(Error);
  expect(standIn).toMatchObject({
    name: "Error",
    message: "boom",
    stack: failure.stack,
  });
  expect("callId" in (standIn ?? {})).toBe(false);
});

test("its code failed an assertion: the story's step gets its copy, its values the originals (Storybook's `processError` diffs them there, writing on the copy), the rest its (`callId` among them); the error itself untouched", async () => {
  const thrown: unknown[] = [];
  const step = async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      thrown.push(error);
      throw error;
    }
  };
  const actual = new Set([2]);
  const assertion = Object.assign(new Error("expected 2 to be 3"), {
    name: "AssertionError",
    actual,
    expected: new Set([3]),
    showDiff: true,
  });
  Object.defineProperty(assertion, "callId", { value: "story--1-expect" });
  const failedAssertion = { failure: { value: assertion } };
  expect(
    await inStory({ step }, () =>
      around("Then it adds up", () => Promise.resolve(failedAssertion)),
    ),
  ).toBe(failedAssertion);
  const [copy] = thrown as Error[];
  expect(copy).not.toBe(assertion);
  expect(copy).toBeInstanceOf(Error);
  expect(copy).toMatchObject({
    name: "AssertionError",
    message: "expected 2 to be 3",
    stack: assertion.stack,
    callId: "story--1-expect",
    showDiff: true,
  });
  expect(Reflect.get(copy ?? {}, "actual")).toBe(actual);
  // What Storybook's `processError` makes of it (the same function, the same rule).
  expect(stripVTControlCharacters(String(diffOf(copy ?? {})))).toContain(
    "  Set {\n-   3,\n+   2,\n  }",
  );
  expect("diff" in assertion).toBe(false);
  expect(assertion.actual).toBe(actual);
});

test('an assertion Storybook\'s `expect` diffed already (its values text): the copy keeps that diff, without the values Storybook would diff again (`Expected: "3"`)', async () => {
  const thrown: unknown[] = [];
  const step = async (_label: string, play: () => Promise<void>) => {
    try {
      await play();
    } catch (error) {
      thrown.push(error);
      throw error;
    }
  };
  const assertion = Object.assign(new Error("expected 2 to be 3"), {
    name: "AssertionError",
    actual: "2",
    expected: "3",
    showDiff: true,
    diff: "- 3\n+ 2",
  });
  await inStory({ step }, () =>
    around("Then it adds up", () =>
      Promise.resolve({ failure: { value: assertion } }),
    ),
  );
  const [copy = {}] = thrown as object[];
  expect(Reflect.get(copy, "diff")).toBe("- 3\n+ 2");
  expect(
    ["actual", "expected", "showDiff"].filter((key) => key in copy),
  ).toEqual([]);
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
