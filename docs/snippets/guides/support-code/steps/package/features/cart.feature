Feature: Cart

  Scenario: A package's steps
    Given 30 dollars in the cart
    And 12 dollars in the cart
    Then the total is $42
    And the cart is in USD
