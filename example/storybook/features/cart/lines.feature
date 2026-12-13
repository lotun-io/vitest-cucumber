@tag(cart)
Feature: Lines
  A line is removed from the cart; a cart without lines is empty.

  Background:
    Given the stories of "src/components/Cart.stories.tsx"

  Scenario: Removing a line
    Given the "WithItems" story
    When I remove "Bamboo case"
    Then the cart has 1 item

  Scenario: Removing every line
    Given the "WithItems" story
    When I remove "Leather bag"
    And I remove "Bamboo case"
    Then the cart is empty

  Scenario: A cart with lines of the scenario's own
    An unmounted story: a step mounts it, with args of the scenario's own.

    Given the unmounted "Empty" story
    When I mount the story with the args:
      """json
      {
        "lines": [
          { "product": "Linen shirt", "price": 49, "quantity": 2 },
          { "product": "Wool socks", "price": 9.5, "quantity": 3 }
        ]
      }
      """
    Then the cart has 5 items
    And shipping is Free
