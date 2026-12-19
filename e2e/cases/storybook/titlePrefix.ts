import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { titlePrefix } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a feature's stories are listed under its stories file's full title, its entry's `titlePrefix` included, a written title or Storybook's automatic one (the feature files' own `titlePrefix` never applies), and its stories file's docs page shows it",
  modes: ["storybook", "storybook-ui-build"],
  config: titlePrefix,
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
    "src/shop/Cart.stories.ts": `
import { createElement } from "react";
import { Button } from "../Button.ts";

export default {
  render: (args: { label: string }) => createElement(Button, args),
  args: { label: "Cart" },
};

export const Basic = {};
`,
    "features/cart.feature": `
Feature: Cart

  Background:
    Given the stories of "src/shop/Cart.stories.ts"

  Scenario: Basic
    Given the "Basic" story
    Then the button says "Cart"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Primary": { state: "passed", line: 6 },
        "Cart > Basic": { state: "passed", line: 6 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "app-button-feature-button--primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
        "app-shop-cart-feature-cart--basic": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/shop/Cart.stories.ts"',
            '✓ Given the "Basic" story',
            '✓ Then the button says "Cart"',
          ],
        },
      }),
      expect.docs("app-button--docs", [
        `
{keyword:Feature}: Button

  {keyword:Background}:
    {keyword:Given }the stories of "src/Button.stories.ts"

  {keyword:Scenario}: Primary
    {keyword:Given }the "Primary" story
    {keyword:Then }the button says "Primary"
`,
      ]),
      expect.docs("app-shop-cart--docs", [
        `
{keyword:Feature}: Cart

  {keyword:Background}:
    {keyword:Given }the stories of "src/shop/Cart.stories.ts"

  {keyword:Scenario}: Basic
    {keyword:Given }the "Basic" story
    {keyword:Then }the button says "Cart"
`,
      ]),
    ),
  ],
});
