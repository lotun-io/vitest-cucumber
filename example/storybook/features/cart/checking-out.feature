@tag(cart)
Feature: Checking out
  A cart is checked out with its lines; an empty one can't be.

  Background:
    Given the stories of "src/components/Cart.stories.tsx"

  Scenario: An empty cart can't be checked out
    Given the "Empty" story
    Then the "Check out" button is disabled

  Scenario: Checking out the cart's lines
    Given the "WithItems" story
    When I change the quantity of "Leather bag" to 2
    And I click the "Check out" button
    Then the cart was checked out with:
      """json
      [
        { "product": "Leather bag", "quantity": 2 },
        { "product": "Bamboo case", "quantity": 2 }
      ]
      """
