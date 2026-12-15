import { expect, test } from "vitest";
import { createMadeStories } from "../madeStories.ts";

const stories = (code: string, title = "Cart") => ({
  code,
  title,
  titles: { One: "Cart/One" },
});

test("a feature never made is another, for the page and for the index", () => {
  const made = createMadeStories();
  expect(made.servedAnother("/f/cart.feature", "text")).toBe(true);
  expect(made.indexedAnother("/f/cart.feature", stories("code"))).toBe(true);
});

test("the page's and the index's records are apart: each another only against its own", () => {
  const made = createMadeStories();
  made.served("/f/cart.feature", "text");
  expect(made.servedAnother("/f/cart.feature", "text")).toBe(false);
  expect(made.servedAnother("/f/cart.feature", "other")).toBe(true);
  expect(made.indexedAnother("/f/cart.feature", stories("text"))).toBe(true);
  made.indexed("/f/cart.feature", stories("code"));
  expect(made.indexedAnother("/f/cart.feature", stories("code"))).toBe(false);
});

test("what the index is made of: the module's code and its titles", () => {
  const made = createMadeStories();
  made.indexed("/f/cart.feature", stories("code"));
  expect(made.indexedAnother("/f/cart.feature", stories("other"))).toBe(true);
  expect(made.indexedAnother("/f/cart.feature", stories("code", "Shop"))).toBe(
    true,
  );
  expect(
    made.indexedAnother("/f/cart.feature", {
      ...stories("code"),
      titles: { One: "Shop/One" },
    }),
  ).toBe(true);
});

test("a failed plan is another, and forgets the last made", () => {
  const made = createMadeStories();
  made.served("/f/cart.feature", "text");
  made.indexed("/f/cart.feature", stories("code"));
  expect(made.servedAnother("/f/cart.feature", undefined)).toBe(true);
  expect(made.indexedAnother("/f/cart.feature", undefined)).toBe(true);
  made.served("/f/cart.feature", undefined);
  made.indexed("/f/cart.feature", undefined);
  expect(made.servedAnother("/f/cart.feature", "text")).toBe(true);
  expect(made.indexedAnother("/f/cart.feature", stories("code"))).toBe(true);
});

test("a feature's path with `\\\\` is the same feature", () => {
  const made = createMadeStories();
  made.served("C:\\f\\cart.feature", "text");
  expect(made.servedAnother("C:/f/cart.feature", "text")).toBe(false);
});
