@cart
Feature: Lines
  A line is removed from the cart; a cart without lines is empty.

  Background:
    Given a cart with:
      """json
      [
        { "product": "Leather bag", "price": 39.99, "quantity": 1 },
        { "product": "Bamboo case", "price": 19.99, "quantity": 2 }
      ]
      """

  Scenario: Removing a line
    When I remove "Bamboo case"
    Then the cart has 1 item

  Scenario: Removing every line
    When I remove "Leather bag"
    And I remove "Bamboo case"
    Then the cart is empty
