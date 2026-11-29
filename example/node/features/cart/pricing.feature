Feature: Pricing

  Background:
    Given a cart with:
      """json
      [
        { "product": "Leather bag", "price": 39.99, "quantity": 1 },
        { "product": "Bamboo case", "price": 19.99, "quantity": 2 }
      ]
      """

  Rule: A line costs its price times its quantity

    @smoke
    Scenario: The subtotal
      Then the subtotal is $79.97

    Scenario: Changing a quantity
      When I change the quantity of "Leather bag" to 2
      Then the subtotal is $119.96

  Rule: Shipping is free from $100

    Scenario Outline: Shipping with <quantity> leather bags
      When I change the quantity of "Leather bag" to <quantity>
      Then shipping is <shipping>
      And the total is <total>

      Examples:
        | quantity | shipping | total   |
        |        1 | $5.00    | $84.97  |
        |        3 | Free     | $159.95 |
