import type { PickleTable } from "@cucumber/messages";
import { describe, expect, test } from "vitest";
import { DataTable } from "../dataTable.ts";

/** A pickle's table of `rows`, as cucumber's compiler makes it. */
const pickleTable = (rows: string[][]): PickleTable => ({
  rows: rows.map((row) => ({ cells: row.map((value) => ({ value })) })),
});

const items = [
  ["name", "price"],
  ["apple", "3"],
  ["pear", "5"],
];

describe("cucumber's data table", () => {
  test("made of a pickle's table or of rows: the same table", () => {
    expect(new DataTable(pickleTable(items)).raw()).toEqual(items);
    expect(new DataTable(items).raw()).toEqual(items);
  });

  test("raw: every row, a copy of the list", () => {
    const table = new DataTable(items);
    table.raw().pop();
    expect(table.raw()).toEqual(items);
  });

  test("rows: every row but the first", () => {
    const table = new DataTable(items);
    expect(table.rows()).toEqual([
      ["apple", "3"],
      ["pear", "5"],
    ]);
    // The table keeps its first row.
    expect(table.raw()).toEqual(items);
  });

  test("hashes: each row but the first by the first's cells; none of an empty table", () => {
    expect(new DataTable(items).hashes()).toEqual([
      { name: "apple", price: "3" },
      { name: "pear", price: "5" },
    ]);
    expect(new DataTable([]).hashes()).toEqual([]);
  });

  test("rowsHash: each row's second cell by its first, of a table of two columns", () => {
    expect(
      new DataTable([
        ["name", "apple"],
        ["price", "3"],
      ]).rowsHash(),
    ).toEqual({ name: "apple", price: "3" });
  });

  test("rowsHash of a table with a row that isn't two columns: cucumber's error", () => {
    expect(() =>
      new DataTable([["name", "apple"], ["price"]]).rowsHash(),
    ).toThrow(
      "rowsHash can only be called on a data table where all rows have exactly two columns",
    );
    expect(() => new DataTable([["a", "b", "c"]]).rowsHash()).toThrow(
      "exactly two columns",
    );
  });

  test("transpose: a table of its columns as rows", () => {
    expect(new DataTable(items).transpose().raw()).toEqual([
      ["name", "apple", "pear"],
      ["price", "3", "5"],
    ]);
  });
});
