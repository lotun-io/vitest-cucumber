// The Introduction's tags (`@smoke`, `@tag(slow)`), checked: not quoted.
import { Before } from "@lotun/vitest-cucumber";
import { expect, TestRunner } from "vitest";

Before(() => {
  expect([...(TestRunner.getCurrentTest()?.tags ?? [])].sort()).toEqual(["@smoke", "slow"]);
});
