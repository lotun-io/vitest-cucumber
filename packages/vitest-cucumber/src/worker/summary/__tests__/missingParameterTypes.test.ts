import type { ParameterType } from "@cucumber/messages";
import type { Query } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { usedMissingTypes } from "../missingParameterTypes.ts";

/** A run's query, as much as the check reads: its undefined steps' texts, its parameter types. */
const queryOf = (
  texts: string[],
  parameterTypes: Partial<ParameterType>[] = [],
) =>
  ({
    undefinedStepTexts: () => texts,
    parameterTypes: () =>
      parameterTypes.map((each) => ({
        useForSnippets: true,
        preferForRegularExpressionMatch: false,
        ...each,
      })),
  }) as unknown as Query;

/** A missing parameter type's message: the expression, the first missing name. */
const missing = (expression: string, name: string) => ({ expression, name });

test("a missing type is listed if its expression matches an undefined step's text, the missing type matching anything", () => {
  const used = missing("two {fruit}", "fruit");
  const unused = missing("the {coupon}", "coupon");
  expect(usedMissingTypes(queryOf(["two apples"]), [used, unused])).toEqual([
    used,
  ]);
  expect(usedMissingTypes(queryOf([]), [used, unused])).toEqual([]);
});

test("an expression with several missing types: each gets a stand-in", () => {
  const both = missing("{count} {fruit} in the cart", "count");
  expect(usedMissingTypes(queryOf(["two apples in the cart"]), [both])).toEqual(
    [both],
  );
  expect(usedMissingTypes(queryOf(["two apples"]), [both])).toEqual([]);
});

test("the run's own parameter types match as they're defined, the built-in ones as cucumber's", () => {
  const withOwn = missing("a {color} {fruit}", "fruit");
  const types = [{ name: "color", regularExpressions: ["red|green"] }];
  expect(usedMissingTypes(queryOf(["a red apple"], types), [withOwn])).toEqual([
    withOwn,
  ]);
  expect(usedMissingTypes(queryOf(["a blue apple"], types), [withOwn])).toEqual(
    [],
  );
  const withBuiltIn = missing("{int} {fruit}", "fruit");
  expect(usedMissingTypes(queryOf(["2 apples"]), [withBuiltIn])).toEqual([
    withBuiltIn,
  ]);
  expect(usedMissingTypes(queryOf(["two apples"]), [withBuiltIn])).toEqual([]);
});

test("an expression that can't be told is listed: a name no parameter type may have, a syntax error", () => {
  const dotted = missing("the order {order.id}", "order.id");
  const broken = missing("a cart (", "cart");
  expect(usedMissingTypes(queryOf(["another step"]), [dotted, broken])).toEqual(
    [dotted, broken],
  );
});
