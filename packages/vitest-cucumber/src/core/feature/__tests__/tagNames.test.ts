import { expect, test } from "vitest";
import { invalidTagReason } from "../tagNames.ts";

test("Vitest's rules for a tag's name, its messages", () => {
  expect(invalidTagReason("@smoke")).toBeUndefined();
  expect(invalidTagReason("@ui-checkout:v2")).toBeUndefined();
  for (const name of ["@a(b)", "@x&y", "@a|b", "@!x", "@a*"]) {
    expect(invalidTagReason(name)).toBe(
      `Tag name "${name}" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`,
    );
  }
  expect(invalidTagReason("and")).toBe(
    'Tag name "and" is invalid. Tag names cannot be a logical operator like "and", "or", "not".',
  );
});
