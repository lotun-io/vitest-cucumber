Feature: Cart

  @smoke @tag(slow)
  Scenario: Adding products
    When I add 2 "Bamboo case"
    Then the cart has 2 items
