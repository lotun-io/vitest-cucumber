import { getCurrentStory } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import type { RunnerTestCase, TestAttachment, TestContext } from "vitest";

// Vitest's module while Vitest runs the scenario: none in Storybook's preview, which has no Vitest.
const vitest = import.meta.env.VITEST_WORKER_ID
  ? await import("vitest")
  : undefined;

/** The running scenario's Vitest test. */
const currentTest = (): RunnerTestCase => {
  const test = vitest?.TestRunner.getCurrentTest();
  if (!test) {
    throw new Error("No Vitest test is running");
  }
  return test;
};

/** The running story's context. */
const currentStory = (): StoryContext => {
  const story = getCurrentStory<StoryContext>();
  if (!story) {
    throw new Error("No story is running");
  }
  return story;
};

/** In Storybook's preview there's no test to annotate: the annotation is only returned. */
const previewAnnotate: TestContext["annotate"] = async (
  message: string,
  typeOrAttachment?: string | TestAttachment,
  attachmentAfterType?: TestAttachment,
) => {
  const [type, attachment] =
    typeof typeOrAttachment === "string"
      ? [typeOrAttachment, attachmentAfterType]
      : ["notice", typeOrAttachment];
  // To see annotations in the browser's console:
  // console.log(`${type}: ${message}`, attachment ?? "");
  return { message, type, attachment };
};

export const support = defineSupport({
  world: (context) => ({
    // … the rest of your World
    /** An annotation on the scenario's test: Vitest's `annotate`, none in Storybook's preview. */
    get annotate(): TestContext["annotate"] {
      return vitest ? currentTest().context.annotate : previewAnnotate;
    },
    /** Aborted as Vitest cancels the scenario's test, or as Storybook tears its story down. */
    get signal(): AbortSignal {
      return vitest ? currentTest().context.signal : currentStory().abortSignal;
    },
  }),
});
