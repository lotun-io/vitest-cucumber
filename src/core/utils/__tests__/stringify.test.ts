import { expect, test } from "vitest";
import { parsedJson, stringify } from "../stringify.ts";

/** What `code`, an expression of a module's, gives. */
const valueOf = (code: string) =>
  import(
    /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(`export default ${code};`)}`
  ).then((module: { default: unknown }) => module.default);

const value = {
  text: "\u2028 and \u2029, a \"quote\", a \\ and a line\nend, ${x} `y` 'z'",
  list: [1, null, true],
};

test.for([
  ["stringify", stringify],
  ["parsedJson", parsedJson],
] as const)(
  "%s: the same value as the module runs, on one line",
  async ([, write]) => {
    const code = write(value);
    expect(code).not.toMatch(/[\n\u2028\u2029]/);
    expect(await valueOf(code)).toEqual(value);
  },
);
