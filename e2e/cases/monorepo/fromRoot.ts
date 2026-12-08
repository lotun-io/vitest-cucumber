import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { monorepo } from "../configs.ts";
import { packageFiles } from "./_meta.ts";

export default testCase({
  name: "run from the monorepo's root, each package runs with its own support code",
  config: monorepo,
  files: { ...packageFiles("a"), ...packageFiles("b") },
  expect: [
    expect.vitest(
      expect.tests({
        "A > In package a": "passed",
        "B > In package b": "passed",
      }),
    ),
  ],
});
