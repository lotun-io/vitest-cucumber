Feature: Cart, in a Storybook project

  Background:
    Given the stories of "src/Button.stories.tsx"

  Scenario: Adding products
    Given the "Primary" story
    When I add 2 "Bamboo case"
    Then the cart has 2 items
