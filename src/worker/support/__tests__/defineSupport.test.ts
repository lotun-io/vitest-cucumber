import { afterEach, expect, test } from "vitest";
import { defineSupport } from "../defineSupport.ts";
import { startRecording, stopRecording } from "../recording.ts";

afterEach(() => {
  stopRecording();
});

const literal =
  'defineSupport\'s compatibility is read before the support code runs: write it as a literal (compatibility: ["@cucumber/cucumber"]) in a support file the "import" option lists';

test("its compatibility as main read it: the call goes on", () => {
  startRecording(["@cucumber/cucumber"]);
  expect(() =>
    defineSupport({ compatibility: ["@cucumber/cucumber"] }),
  ).not.toThrow();
  // Without one: nothing to check (main read it from this call, or from none).
  startRecording(["@cucumber/cucumber"]);
  expect(() => defineSupport({})).not.toThrow();
});

test("another value than main read (built as the code runs, or a call in a file main didn't read): the plugin's error at the call", () => {
  startRecording([]);
  expect(() =>
    defineSupport({ compatibility: ["@cucumber/cucumber"] }),
  ).toThrow(literal);
  startRecording(["@cucumber/cucumber"]);
  expect(() =>
    defineSupport({
      compatibility: "@cucumber/cucumber" as unknown as ["@cucumber/cucumber"],
    }),
  ).toThrow(literal);
});

test("a feature main read nothing for (a host that runs no cucumber code): never checked", () => {
  startRecording(undefined);
  expect(() =>
    defineSupport({ compatibility: ["@cucumber/cucumber"] }),
  ).not.toThrow();
});
