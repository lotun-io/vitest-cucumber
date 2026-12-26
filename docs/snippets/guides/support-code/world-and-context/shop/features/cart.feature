Feature: Cart

  Scenario: Adding products
    When I add 2 "Bamboo case"
    Then the cart at "http://localhost:3000/cart" has 2 items

  Scenario: Its own World
    Then the cart at "http://localhost:3000/cart" has 0 items
