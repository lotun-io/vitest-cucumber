import { expect, test } from "vitest";
import { uncachedModules } from "../uncachedModules.ts";

/** The address Vite gets for a request of `url`: the middleware's, once it has gone on. */
const passedOn = (url: string | undefined) => {
  const request = { url };
  let passed: { url: string | undefined } | undefined;
  uncachedModules(request as never, {} as never, () => {
    passed = { ...request };
  });
  return passed;
};

const support = "/@id/__x00__@lotun/storybook-cucumber:preview-support";
const features = "/@id/__x00__@lotun/storybook-cucumber:features";

test("the support module and the features map lose their version, and nothing else", () => {
  expect(passedOn(`${support}?v=1a2b3c4d`)).toEqual({ url: support });
  expect(passedOn(`${features}?v=1a2b3c4d`)).toEqual({ url: features });
  expect(passedOn(`${support}?t=1767100000000&v=1a2b3c4d`)).toEqual({
    url: `${support}?t=1767100000000`,
  });
  expect(passedOn(support)).toEqual({ url: support });
});

test.for([
  "/@fs/project/node_modules/@lotun/storybook-cucumber/dist/index.mjs?v=1a2b3c4d",
  "/node_modules/.cache/storybook/sb-vite/deps/react.js?v=1a2b3c4d",
  `${support}-other?v=1a2b3c4d`,
  "//",
  undefined,
])("any other request is passed on as it is: %s", (url) => {
  expect(passedOn(url)).toEqual({ url });
});
