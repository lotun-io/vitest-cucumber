Feature: Cart

  Scenario: Adding products
    Given a cart
    When I add 2 "Bamboo case"
    And I add 1 "Leather bag"
    Then the lines are:
      | product     | quantity |
      | Bamboo case |        2 |
      | Leather bag |        1 |
    And the receipt is:
      """
      2 × Bamboo case
      1 × Leather bag
      """

  Scenario: A cart from a table
    Given a cart:
      | product     | quantity |
      | Bamboo case |        2 |
    Then the cart has 2 items

  Scenario: A cart from JSON
    Given a cart:
      """json
      [{ "product": "Leather bag", "quantity": 1 }]
      """
    Then the cart has 1 item
