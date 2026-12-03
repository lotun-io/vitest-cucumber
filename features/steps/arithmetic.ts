import { DataTable } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { Given, Then, When } from "../support/world.ts";

Given("a value of {int}", (world, n) => {
  world.value = n;
});

When("I double it", (world) => {
  world.value *= 2;
});

When("I add {int}", (world, n) => {
  world.value += n;
});

Then("the value should be {int}", (world, expected) => {
  expect(world.value).toBe(expected);
});

Then("the world value should be {int}", (world, expected) => {
  expect(world.value).toBe(expected);
});

// `When` and `Then` are `Given`'s aliases: they register too.
When("the value is doubled", (world) => {
  world.value *= 2;
});

Then("the value is incremented", (world) => {
  world.value += 1;
});

Given("an arrow value of {int}", (world, n) => {
  world.value = n;
});

// A real DataTable instance, the step's last argument.
Given("the following values:", (world, { dataTable }) => {
  expect(dataTable).toBeInstanceOf(DataTable);
  const [row] = dataTable?.hashes() ?? [];
  world.value = Number(row?.value);
});

// Every DataTable accessor (raw, rows, hashes, rowsHash, transpose).
Given("a table with every accessor:", (_world, { dataTable }) => {
  const table = dataTable ?? new DataTable([]);
  expect(table.raw()).toEqual([
    ["key", "value"],
    ["a", "1"],
    ["b", "2"],
  ]);
  expect(table.rows()).toEqual([
    ["a", "1"],
    ["b", "2"],
  ]);
  expect(table.hashes()).toEqual([
    { key: "a", value: "1" },
    { key: "b", value: "2" },
  ]);
  expect(table.rowsHash()).toEqual({ key: "value", a: "1", b: "2" });
  expect(table.transpose().raw()).toEqual([
    ["key", "a", "b"],
    ["value", "1", "2"],
  ]);
});
