import { expect, test } from "vitest";
import { stringify } from "../stringify.ts";

const text = "a\u2028b\u2029c";

test("U+2028 and U+2029 escaped, the value the same", () => {
  const code = stringify({ text });
  expect(code).not.toMatch(/[\u2028\u2029]/);
  expect(JSON.parse(code)).toEqual({ text });
  expect(new Function(`return ${code};`)()).toEqual({ text });
  expect(stringify([text], 2)).toBe(`[\n  "a\\u2028b\\u2029c"\n]`);
});

test("the lines after it numbered as written (V8 counts a raw one as a line's end)", () => {
  const lineOf = (json: string) => {
    try {
      new Function(`const value = ${json};\nthrow new Error("here");`)();
    } catch (error) {
      return /<anonymous>:(\d+):/.exec(String((error as Error).stack))?.[1];
    }
    return undefined;
  };
  expect(lineOf(JSON.stringify(text))).not.toBe(lineOf(JSON.stringify("ab")));
  expect(lineOf(stringify(text))).toBe(lineOf(JSON.stringify("ab")));
});
