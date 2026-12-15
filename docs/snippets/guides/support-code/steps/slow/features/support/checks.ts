// What Guides › Support code › Steps' Timeouts says of a tag's `timeout` (`../../vitest.config.ts`,
// `../reports.feature`), checked: the tagged scenario's limit, its hooks inside it. Not quoted.
import { After, When } from "@lotun/vitest-cucumber";
import { expect, TestRunner } from "vitest";

When("the yearly report is made", () => undefined);

After(() => {
  expect(TestRunner.getCurrentTest()?.timeout).toBe(30_000);
});
