import { expect, test } from "vitest";
import { stylerOf, textStart } from "../style.ts";

test("without colors, or without a style: the text as it is", () => {
  expect(stylerOf({ colors: false })("a step", "red")).toBe("a step");
  expect(stylerOf({ colors: true })("a step")).toBe("a step");
  expect(textStart({ colors: false })).toBe("");
});

test("with colors: a color closes with the default foreground and background, which the summary starts with", () => {
  const style = stylerOf({ colors: true });
  expect(style("a step", "red")).toBe("\u001b[31ma step\u001b[39;49m");
  expect(style("a step", "bold")).toBe("\u001b[1ma step\u001b[22m");
  expect(textStart({ colors: true })).toBe("\u001b[39;49m");
});

test("several styles: the first outermost", () => {
  expect(stylerOf({ colors: true })("a step", ["cyan", "bold"])).toBe(
    "\u001b[36m\u001b[1ma step\u001b[22m\u001b[39;49m",
  );
});
