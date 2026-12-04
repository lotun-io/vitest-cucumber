import { describe, expect, test } from "vitest";
import { addedTagsOf, readTag, tagError } from "../gherkinTags.ts";
import { planOf } from "../plan.ts";

const planned = (content: string) =>
  planOf(content, "features/a.feature", "en");
const testTags = (content: string) =>
  planned(content).gherkin?.pickles.map(({ name, tags }) => [
    name,
    tags.map((tag) => tag.name),
  ]);

describe("a tag as written", () => {
  test("a plain tag, @tag(<name>), @tag(!<name>): the name exactly as written", () => {
    expect(readTag("@smoke")).toEqual({ name: "@smoke", remove: false });
    expect(readTag("@tag(dev)")).toEqual({ name: "dev", remove: false });
    expect(readTag("@tag(!dev)")).toEqual({ name: "dev", remove: true });
    expect(readTag("@tag(!@smoke)")).toEqual({ name: "@smoke", remove: true });
  });

  test("refused: a `!` anywhere but @tag(!…)'s first, an empty or unclosed @tag(…), Vitest's rules", () => {
    for (const text of [
      "@!dev",
      "@dev!",
      "@tag(dev!)",
      "@tag(!!dev)",
      "@tag(!dev&x)",
    ]) {
      expect(readTag(text).error).toMatch(/^Tag name ".*" is invalid\./);
    }
    // Empty or unclosed: Vitest's message for the text as written.
    for (const text of ["@tag()", "@tag(!)", "@tag(!dev", "@tag(dev"]) {
      expect(readTag(text).error).toBe(
        `Tag name "${text}" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
      );
    }
  });
});

describe("a feature's tags", () => {
  test("Gherkin's pieces joined back: @tag(!@smoke) is one tag, @a @b two", () => {
    const feature = `@smoke @a@b
Feature: F

  @tag(!@smoke) @tag(dev)
  Scenario: S
    Given a step
`;
    expect(testTags(feature)).toEqual([["S", ["@a", "@b", "dev"]]]);
    expect(addedTagsOf(planned(feature).gherkin?.document)).toEqual([
      "@smoke",
      "@a",
      "@b",
      "dev",
    ]);
  });

  test("combined in Gherkin's order: a removal takes away, a later tag puts back, a removal is no tag", () => {
    expect(
      testTags(`@slow @tag(dev)
Feature: Cart

  @tag(!@slow) @tag(!dev)
  Scenario: Quick
    Given a step

  Rule: R
    @tag(!@slow)
    Scenario Outline: Sizes <n>
      Given a step

      @slow
      Examples:
        | n |
        | 1 |

      Examples:
        | n |
        | 2 |
`),
    ).toEqual([
      ["Quick", []],
      ["Sizes 1", ["dev", "@slow"]],
      ["Sizes 2", ["dev"]],
    ]);
  });

  test("pieces split by a space aren't joined: the first tag that can't be read, at its place", () => {
    const split = planned(`Feature: F

  @ok @tag(! @smoke)
  Scenario: S
    Given a step
`);
    expect(tagError(split.gherkin?.document)).toEqual({
      message:
        'Tag name "@tag(!" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".',
      line: 3,
      column: 7,
    });
  });
});
