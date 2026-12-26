import {
  buildSupportCode,
  type SupportCodeBuilder,
  type SupportCodeLibrary,
} from "@cucumber/core";
import { expect, test } from "vitest";
import { IdGenerator } from "../../../utils/idGenerator.ts";
import {
  createSupportCodeBuilder,
  DefinitionError,
} from "../supportCodeBuilder.ts";

const at = (line: number) => ({ uri: "steps.ts", location: { line } });

/**
 * One support code of every kind, defined on `builder` (a step before the parameter type it uses):
 * parameter types with each option and kind of `regexp` (one, a string, an array), an undefined
 * parameter type's expression twice, a hook with empty tags.
 */
const defineSample = (builder: SupportCodeBuilder) =>
  builder
    .step({ pattern: "a {color} car", fn: () => "car", sourceReference: at(1) })
    .parameterType({
      name: "color",
      regexp: /red|blue/,
      transformer: (color) => color.toUpperCase(),
      sourceReference: at(2),
    })
    .step({
      pattern: /^I have (\d+) cukes$/,
      fn: () => 1,
      sourceReference: at(3),
    })
    .step({ pattern: /^flagged$/i, fn: () => 2, sourceReference: at(4) })
    .step({ pattern: "a {flavor}", fn: () => 3, sourceReference: at(5) })
    .beforeHook({ fn: () => 4, sourceReference: at(6) })
    .beforeHook({
      name: "tagged",
      tags: "@a and not @b",
      fn: () => 5,
      sourceReference: at(7),
    })
    .afterHook({ tags: "@b", fn: () => 6, sourceReference: at(8) })
    .beforeAllHook({ name: "first", fn: () => 7, sourceReference: at(9) })
    .afterAllHook({ fn: () => 8, sourceReference: at(10) })
    .parameterType({
      name: "size",
      regexp: String.raw`\d+cm`,
      transformer: (size) => Number.parseInt(size, 10),
      preferForRegexpMatch: true,
      sourceReference: at(11),
    })
    .parameterType({
      name: "pet",
      regexp: ["cat", "dog"],
      useForSnippets: false,
      sourceReference: at(12),
    })
    .step({
      pattern: /^a box of (\d+cm)$/,
      fn: () => 9,
      sourceReference: at(13),
    })
    .step({ pattern: "my {pet}", fn: () => 10, sourceReference: at(14) })
    .step({ pattern: "a {flavor}", fn: () => 11, sourceReference: at(15) })
    .beforeHook({ tags: "", fn: () => 12, sourceReference: at(16) })
    .build();

/** What a library gives core's test plans and the runner, as plain data. */
const lookupsOf = (library: SupportCodeLibrary) => ({
  envelopes: JSON.parse(JSON.stringify(library.toEnvelopes())) as unknown,
  steps: [
    "a red car",
    "I have 42 cukes",
    "FLAGGED",
    "a vanilla",
    "a box of 30cm",
    "my dog",
  ].map((text) =>
    library.findAllStepsBy(text).map(({ def, args }) => ({
      id: def.id,
      args: args.map((arg) => arg.getValue(null)),
    })),
  ),
  before: [[], ["@a"], ["@a", "@b"]].map((tags) =>
    library.findAllBeforeHooksBy(tags).map(({ id }) => id),
  ),
  after: [[], ["@b"]].map((tags) =>
    library.findAllAfterHooksBy(tags).map(({ id }) => id),
  ),
  beforeAll: library
    .getAllBeforeAllHooks()
    .map(({ id, name }) => ({ id, name })),
  afterAll: library.getAllAfterAllHooks().map(({ id }) => id),
  sources: library.getAllSources(),
  snippets: ["a blue car with 3 doors", "my cat in a 30cm box"].map((text) =>
    library
      .getExpressionGenerator()
      .generateExpressions(text)
      .map(({ source }) => source),
  ),
});

test("the port builds what core's builder builds: the same envelopes, matches, hooks, sources and snippets (fails if the pinned core's builder changes)", () => {
  const core = lookupsOf(
    defineSample(buildSupportCode({ newId: IdGenerator.incrementing() })),
  );
  const ours = lookupsOf(
    defineSample(
      createSupportCodeBuilder({ newId: IdGenerator.incrementing() }),
    ),
  );
  expect(ours).toEqual(core);
  // The sample has a match of each kind, and an undefined parameter type.
  expect(core.steps.map((matches) => matches.length)).toEqual([
    1, 1, 1, 0, 1, 1,
  ]);
  // The preferred type transforms a regexp's group; one not for snippets isn't suggested.
  expect(core.steps[4]).toEqual([{ id: expect.any(String), args: [30] }]);
  expect(core.snippets[1]).toEqual(["my cat in a {size} box"]);
  expect(core.envelopes).toContainEqual({
    undefinedParameterType: { name: "flavor", expression: "a {flavor}" },
  });
});

test("a definition cucumber refuses: a DefinitionError with the sourceReference it was given, cucumber's error its cause", () => {
  const refused = (define: (builder: SupportCodeBuilder) => unknown) => {
    try {
      define(createSupportCodeBuilder({ newId: IdGenerator.incrementing() }));
    } catch (error) {
      return error;
    }
    throw new Error("not refused");
  };
  const step = at(2);
  const expression = refused((builder) =>
    builder
      .step({ pattern: "fine", fn: () => 1, sourceReference: at(1) })
      .step({ pattern: "a {", fn: () => 1, sourceReference: step })
      .build(),
  );
  if (!(expression instanceof DefinitionError)) {
    throw new Error("not a DefinitionError");
  }
  // The object itself: the caller finds its definition by it.
  expect(expression.sourceReference).toBe(step);
  expect(String(expression.cause)).toContain(
    "This Cucumber Expression has a problem at column 3",
  );
  const type = at(3);
  expect(
    refused((builder) =>
      builder
        .parameterType({ name: "x", regexp: /x/g, sourceReference: type })
        .build(),
    ),
  ).toMatchObject({ sourceReference: type });
  const hook = at(4);
  expect(
    refused((builder) =>
      builder
        .afterHook({ tags: "@a and", fn: () => 1, sourceReference: hook })
        .build(),
    ),
  ).toMatchObject({ sourceReference: hook });
});
