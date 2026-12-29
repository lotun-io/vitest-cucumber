import { Given } from "@lotun/vitest-cucumber";

Given("a skipped step", ({ scenario }) => scenario.skip());
