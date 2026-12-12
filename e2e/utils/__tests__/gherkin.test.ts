import { describe, expect, test } from "vitest";
import {
  cell,
  docString,
  errorCells,
  fileTextOf,
  hasError,
  none,
  quoted,
  regexOf,
  row,
  tagsCell,
  tagsOf,
} from "../gherkin.ts";

describe("a table's cells", () => {
  test("a cell escapes what Gherkin reads in one", () => {
    expect(cell("a|b")).toBe("a\\|b");
    expect(cell("a\\b")).toBe("a\\\\b");
    expect(cell("a\nb")).toBe("a\\nb");
    // The backslash first: an escape written for `|` isn't escaped again.
    expect(cell("\\|")).toBe("\\\\\\|");
  });

  test("a row is its cells, each escaped", () => {
    expect(row(["TEST", "a|b", ""])).toBe("| TEST | a\\|b |  |");
  });
});

describe("a doc string", () => {
  test("its lines between its delimiters, its last newline dropped", () => {
    expect(docString("one\ntwo\n")).toEqual(['"""', "one", "two", '"""']);
    expect(docString("one")).toEqual(['"""', "one", '"""']);
  });

  test("only its last newline is dropped", () => {
    expect(docString("one\n\n")).toEqual(['"""', "one", "", '"""']);
  });

  test("its media type follows its opening delimiter", () => {
    expect(docString("a\n", "ts")).toEqual(['"""ts', "a", '"""']);
  });

  test('a text with """ is delimited by backticks', () => {
    expect(docString('"""\n', "gherkin")).toEqual(["```gherkin", '"""', "```"]);
  });

  test("a text with both delimiters is refused", () => {
    expect(() => docString('"""\n```\n')).toThrow(
      'a doc string can\'t have both """ and ```',
    );
  });

  test("a file's text is its doc string's with the newline written back", () => {
    const text = "one\ntwo\n";
    const [, ...lines] = docString(text);
    expect(fileTextOf(lines.slice(0, -1).join("\n"))).toBe(text);
    // A step without a doc string: an empty file.
    expect(fileTextOf(undefined)).toBe("\n");
  });
});

describe("a quoted name", () => {
  test("in quotes, as a step's {string} reads it", () => {
    expect(quoted("log.txt")).toBe('"log.txt"');
  });

  test('a name with a " is refused', () => {
    expect(() => quoted('a "b"')).toThrow("a quoted name can't have a '\"'");
  });
});

describe("a regular expression as text", () => {
  test("read back with its source and flags", () => {
    const regex = /a\/b\s+\|c/gi;
    const read = regexOf(String(regex));
    expect(read.source).toBe(regex.source);
    expect(read.flags).toBe(regex.flags);
  });

  test("its source may have newlines", () => {
    expect(regexOf("/a\nb/").test("a\nb")).toBe(true);
  });

  test("a text not written /…/flags is refused", () => {
    expect(() => regexOf("a part of a message")).toThrow(
      "not a regular expression written /…/flags: a part of a message",
    );
  });
});

describe("a test's tags as a cell", () => {
  test("none given is an empty cell: not checked", () => {
    expect(tagsCell(undefined)).toBe("");
  });

  test("an empty list is the cell of no tags, read back as no tags", () => {
    expect(tagsCell([])).toBe(none);
    expect(tagsOf(tagsCell([]))).toBe([].join(" "));
  });

  test("tags in their order, read back as written", () => {
    const tags = ["smoke", "slow"];
    expect(tagsCell(tags)).toBe("smoke slow");
    expect(tagsOf(tagsCell(tags))).toBe(tags.join(" "));
  });

  test("a tag named as the cell of no tags is refused", () => {
    expect(() => tagsCell([none])).toThrow(`a tag can't be named ${none}`);
  });
});

describe("an expected error's cells", () => {
  test("a part of a message, a regular expression, or neither", () => {
    expect(errorCells("boom")).toEqual({ part: "boom", matching: "" });
    expect(errorCells(/bo+m/i)).toEqual({ part: "", matching: "/bo+m/i" });
    expect(errorCells(undefined)).toEqual({ part: "", matching: "" });
  });

  test("a part written like a regular expression stays a part", () => {
    const cells = errorCells("/tmp/a/");
    expect(cells).toEqual({ part: "/tmp/a/", matching: "" });
    expect(hasError(["no file /tmp/a/ here"], cells)).toBe(true);
    expect(hasError(["no file tmpxa here"], cells)).toBe(false);
  });

  test("no error expected isn't checked", () => {
    expect(hasError(["boom"], errorCells(undefined))).toBeUndefined();
    expect(hasError([], errorCells(undefined))).toBeUndefined();
  });

  test("some message has the part", () => {
    expect(hasError(["first", "it went boom"], errorCells("boom"))).toBe(true);
    expect(hasError(["first", "second"], errorCells("boom"))).toBe(false);
    expect(hasError([], errorCells("boom"))).toBe(false);
  });

  test("some message matches the regular expression", () => {
    expect(hasError(["first", "it went BOOM"], errorCells(/bo+m/i))).toBe(true);
    expect(hasError(["first", "it went BOOM"], errorCells(/bo+m/))).toBe(false);
  });

  test("both cells given: one message has the part and matches", () => {
    const cells = { part: "boom", matching: "/^it/" };
    expect(hasError(["it went boom"], cells)).toBe(true);
    expect(hasError(["boom", "it went"], cells)).toBe(false);
  });
});
