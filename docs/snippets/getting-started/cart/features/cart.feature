Feature: Cart

  Scenario: Removing a line
    Given a cart with:
      """json
      [
        { "product": "Leather bag", "price": 39.99, "quantity": 1 },
        { "product": "Bamboo case", "price": 19.99, "quantity": 2 }
      ]
      """
    When I remove "Bamboo case"
    Then the cart has 1 item
