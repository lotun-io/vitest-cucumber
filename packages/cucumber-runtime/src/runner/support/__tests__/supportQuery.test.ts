import { HookType } from "@cucumber/messages";
import { expect, test } from "vitest";
import { createSupportQuery } from "../supportQuery.ts";

const sourceReference = { uri: "features/steps.ts", location: { line: 1 } };

test("the support code's messages, kept as they are and looked up: its definitions, hooks, parameter types and undefined ones", () => {
  const envelopes = [
    {
      stepDefinition: {
        id: "def",
        pattern: { source: "a step", type: "CUCUMBER_EXPRESSION" as never },
        sourceReference,
      },
    },
    { hook: { id: "hook", type: HookType.AFTER_TEST_CASE, sourceReference } },
    {
      parameterType: {
        id: "type",
        name: "color",
        regularExpressions: ["red"],
        preferForRegularExpressionMatch: false,
        useForSnippets: true,
      },
    },
    {
      undefinedParameterType: { name: "size", expression: "a {size} cart" },
    },
  ];
  const support = createSupportQuery(envelopes);
  expect(support.envelopes()).toBe(envelopes);
  expect(support.stepDefinition("def")?.id).toBe("def");
  expect(support.hook("hook")?.type).toBe(HookType.AFTER_TEST_CASE);
  expect(support.parameterTypes().map(({ name }) => name)).toEqual(["color"]);
  expect(support.undefinedParameterTypes()).toEqual([
    { name: "size", expression: "a {size} cart" },
  ]);
  expect(support.stepDefinition("none")).toBeUndefined();
  expect(support.hook("none")).toBeUndefined();
});
