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
    expect(readTag("@tag(@tag(yolo))").error).toBe(
      'Tag name "@tag(yolo)" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".',
    );
  });

  test("an @ only as the name's first character, an emoji anywhere", () => {
    expect(readTag("@tag(@😀)")).toEqual({ name: "@😀", remove: false });
    expect(readTag("@tag(!@😀)")).toEqual({ name: "@😀", remove: true });
    expect(readTag("@tag(😀shop)")).toEqual({ name: "😀shop", remove: false });
    for (const [text, name] of [
      ["@tag(a@x)", "a@x"],
      ["@tag(!a@x)", "a@x"],
      ["@tag(@a@x)", "@a@x"],
    ] as const) {
      expect(readTag(text).error).toBe(
        `Tag name "${name}" is invalid. Tag names can have "@" only as the first character.`,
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

  test("the document has each tag as written, whole, at every level: a pickle's tag names one of them", () => {
    const { gherkin } = planned(`@smoke @tag(!@old)
Feature: F

  @tag(@early)
  Scenario: T
    Given a step

  @tag(!@smoke)
  Rule: R
    @a@b @tag(@smoke)
    Scenario Outline: S <n>
      Given a step

      @tag(!@a) @tag(slow)
      Examples:
        | n |
        | 1 |
`);
    const [first, rule] = gherkin?.document.feature?.children ?? [];
    const outline = rule?.rule?.children[0]?.scenario;
    const levels = [
      gherkin?.document.feature?.tags,
      first?.scenario?.tags,
      rule?.rule?.tags,
      outline?.tags,
      outline?.examples[0]?.tags,
    ];
    expect(levels.map((tags) => tags?.map(({ name }) => name))).toEqual([
      ["@smoke", "@tag(!@old)"],
      ["@tag(@early)"],
      ["@tag(!@smoke)"],
      ["@a", "@b", "@tag(@smoke)"],
      ["@tag(!@a)", "@tag(slow)"],
    ]);
    const written = new Map(
      levels.flatMap((tags) => tags ?? []).map(({ id, name }) => [id, name]),
    );
    expect(
      gherkin?.pickles.map(({ tags }) =>
        tags.map(({ name, astNodeId }) => [name, written.get(astNodeId)]),
      ),
    ).toEqual([
      [
        ["@smoke", "@smoke"],
        ["@early", "@tag(@early)"],
      ],
      [
        ["@b", "@b"],
        ["@smoke", "@tag(@smoke)"],
        ["slow", "@tag(slow)"],
      ],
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

  test("a piece with an emoji is joined to the next: the error names the whole tag", () => {
    const feature = planned(`Feature: F

  @ok @tag(😀@x)
  Scenario: S
    Given a step
`);
    expect(tagError(feature.gherkin?.document)).toEqual({
      message:
        'Tag name "😀@x" is invalid. Tag names can have "@" only as the first character.',
      line: 3,
      column: 7,
    });
  });
});
