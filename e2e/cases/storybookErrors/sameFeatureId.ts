import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** A feature named `name` on the button's stories, its file `file`. */
const feature = (name: string) => `
Feature: ${name}

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`;

/** The error features/cart.feature fails with. */
const cartError = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - src/Button.stories.ts already has a feature named "Feature: cart!", rename one of them (story id "button-feature-cart", Storybook's ids ignore case and punctuation)
    features/other.feature:1
    features/cart.feature:1`;

/** The error features/other.feature fails with. */
const otherError = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - src/Button.stories.ts already has a feature named "Feature: Cart", rename one of them (story id "button-feature-cart", Storybook's ids ignore case and punctuation)
    features/cart.feature:1
    features/other.feature:1`;

export default testCase({
  name: "two features on one stories file whose names give one id fail both, each naming the other",
  files: project({
    "features/cart.feature": feature("Cart"),
    "features/other.feature": feature("cart!"),
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/cart.feature", cartError),
      expect.fileError("features/other.feature", otherError),
    ),
    expect.storybook.build(
      expect.buildFailed(cartError),
      expect.buildFailed(otherError),
    ),
  ],
});
