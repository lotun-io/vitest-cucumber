import { readTagsOf } from "@lotun/vitest-cucumber/internal/core";
import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { combineTags, Tag } from "../../storybook.ts";
import { declaredTagsOf, testTagsOf } from "../storybookTags.ts";

test("Storybook's built-in tags: its own constants (`Tag`, `storybook/preview-api`)", async () => {
  expect(Tag).toMatchObject({
    DEV: "dev",
    TEST: "test",
    AUTODOCS: "autodocs",
    MANIFEST: "manifest",
    PLAY_FN: "play-fn",
  });
});

test("a test's tags: its story's, combined in order as Storybook combines them, but Storybook's built-in ones, taken off or not; `@dev` as written is a plain tag", async () => {
  // Read as written (`@tag(<name>)` the tag `<name>`, `readTagsOf`).
  const tags = [
    "@smoke",
    "dev",
    "!dev",
    "!test",
    "autodocs",
    "slow",
    "!smoke",
    "@dev",
  ];
  expect(testTagsOf(tags)).toEqual(["@smoke", "slow", "@dev"]);
  const of = (...read: string[]) => testTagsOf(read);
  // Taken off, then put back: the innermost wins, as on the story.
  expect(of("smoke", "!smoke", "fast")).toEqual(["fast"]);
  expect(of("!smoke", "smoke")).toEqual(["smoke"]);
  expect(of("!smoke")).toEqual([]);
  // `@smoke` is another tag than `smoke`: a plain Gherkin tag isn't taken off by `@tag(!smoke)`.
  expect(of("@smoke", "!smoke")).toEqual(["@smoke"]);
  // The preview's, the meta's and the story's own come first: a scenario's `@tag(!x)` takes theirs off.
  expect(testTagsOf(["visual", "smoke", "!smoke", "slow"])).toEqual([
    "visual",
    "slow",
  ]);
});

test("a project's declared tags: every tag a test may have, so without the `!` forms and the built-in ones, each once; one a scenario takes off still declared (another may have it)", async () => {
  const tags = ["@smoke", "smoke", "!smoke", "dev", "!dev", "slow", "smoke"];
  expect(declaredTagsOf(tags)).toEqual(["@smoke", "smoke", "slow"]);
});

test("Svelte CSF's own tags (`svelte-csf-v5`, a story of a `.stories.svelte` file has it) are built-in too: not a test's, not declared", () => {
  const tags = ["meta", "svelte-csf-v5", "own", "!svelte-csf-v4"];
  expect(testTagsOf(tags)).toEqual(["meta", "own"]);
  expect(declaredTagsOf(tags)).toEqual(["meta", "own"]);
});

test("a scenario's tags as written, combined as Storybook combines them (`combineTags`), are its pickle's (the plugin's own rule)", () => {
  const { gherkin } = planOf(
    [
      "@tag(smoke) @tag(a)",
      "Feature: F",
      "  @tag(!smoke) @tag(b)",
      "  Rule: R",
      "    @tag(smoke) @tag(!a) @tag(c)",
      "    Scenario Outline: O",
      "      Given a step",
      "      @tag(!x) @tag(a)",
      "      Examples:",
      "        | n |",
      "        | 1 |",
      "    @tag(!smoke)",
      "    Scenario: S",
      "      Given a step",
    ].join("\n"),
    "f.feature",
  );
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  const [outline, scenario] = gherkin.pickles;
  if (!outline || !scenario) {
    throw new Error("no pickles");
  }
  expect(readTagsOf(gherkin.document, outline)).toEqual([
    "smoke",
    "a",
    "!smoke",
    "b",
    "smoke",
    "!a",
    "c",
    "!x",
    "a",
  ]);
  for (const pickle of [outline, scenario]) {
    expect(pickle.tags.map(({ name }) => name)).toEqual(
      combineTags(...readTagsOf(gherkin.document, pickle)),
    );
  }
});

test("as Storybook combines a story's tags: a scenario's own `@tag(…)` after its feature's wins, either way", () => {
  // A story's tags as Storybook has them: every story's `dev` and `test`, then the scenario's.
  const combined = (...read: string[]) => combineTags("dev", "test", ...read);
  expect(combined("!dev")).toEqual(["test"]);
  expect(combined("!test")).toEqual(["dev"]);
  // A feature's `@tag(!dev)`, then one scenario's `@tag(dev)` (a pickle's tags: outer first).
  expect(combined("!dev", "dev")).toEqual(["test", "dev"]);
  expect(combined("dev", "!dev")).toEqual(["test"]);
});
