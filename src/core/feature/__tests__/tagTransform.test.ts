import { expect, test } from "vitest";
import { tagsOf } from "../featureTags.ts";
import { planOf } from "../plan.ts";
import { tagOf } from "../tagTransform.ts";

test("`@tag(<name>)` is the tag `<name>`, whatever it is; any other tag as it's written", () => {
  expect(tagOf("@tag(dev)")).toBe("dev");
  expect(tagOf("@tag(!dev)")).toBe("!dev");
  expect(tagOf("@tag(a(b))")).toBe("a(b)");
  expect(tagOf("@smoke")).toBe("@smoke");
  expect(tagOf("@tag()")).toBe("@tag()");
  expect(tagOf("@tags(dev)")).toBe("@tags(dev)");
  expect(tagOf("@tag(dev)x")).toBe("@tag(dev)x");
});

const feature = [
  "@tag(cart)",
  "Feature: Cart",
  "  @smoke @tag(slow)",
  "  Scenario: Adding an item",
  "    Given a step",
  "  Scenario Outline: A coupon for <item>",
  "    Given a step",
  "    @tag(!dev)",
  "    Examples:",
  "      | item   |",
  "      | apples |",
].join("\n");

test("a plan's pickles have them (cucumber's hooks and messages), its tests too, combined in order (`!x` no tag of its own), its document the tags as written", () => {
  const { gherkin, featureTree } = planOf(feature, "cart.feature", "en");
  expect(
    gherkin?.pickles.map(({ tags }) => tags.map(({ name }) => name)),
  ).toEqual([
    ["cart", "@smoke", "slow"],
    ["cart", "!dev"],
  ]);
  expect(gherkin?.document.feature?.tags.map(({ name }) => name)).toEqual([
    "@tag(cart)",
  ]);
  const tests = featureTree.children.flatMap((child) =>
    "children" in child ? child.children : [child],
  );
  expect(tests.map((each) => ("tags" in each ? each.tags : []))).toEqual([
    ["cart", "@smoke", "slow"],
    ["cart"],
  ]);
});

test("a test's tags in order: a later `@tag(!x)` takes `x` off, a later `@tag(x)` puts it back; a plain `@x` is another tag", () => {
  const testTags = (...tags: string[]) => {
    const { featureTree } = planOf(
      [tags.join(" "), "Feature: F", "  Scenario: S", "    Given a step"].join(
        "\n",
      ),
      "f.feature",
      "en",
    );
    const [test] = featureTree.children;
    return test && "tags" in test ? test.tags : [];
  };
  expect(testTags("@tag(smoke)", "@tag(!smoke)", "@tag(slow)")).toEqual([
    "slow",
  ]);
  expect(testTags("@tag(!smoke)", "@tag(smoke)")).toEqual(["smoke"]);
  expect(testTags("@smoke", "@tag(!smoke)")).toEqual(["@smoke"]);
  // A feature's tag taken off by one scenario's: that scenario's test alone.
  const { featureTree } = planOf(
    [
      "@tag(smoke)",
      "Feature: F",
      "  Scenario: Kept",
      "    Given a step",
      "  @tag(!smoke)",
      "  Scenario: Taken off",
      "    Given a step",
    ].join("\n"),
    "f.feature",
    "en",
  );
  expect(
    featureTree.children.map((test) => ("tags" in test ? test.tags : [])),
  ).toEqual([["smoke"], []]);
});

test("a feature file's declared tags: every one its tests may have, as they have them (no `!x`)", () => {
  expect(tagsOf(feature, "cart.feature", "en")).toEqual([
    "cart",
    "@smoke",
    "slow",
  ]);
});
