Feature: Pricing

  Background:
    Given the stories of "src/components/Cart.stories.tsx"

  Rule: A line costs its price times its quantity

    @tag(smoke)
    Scenario: The subtotal
      Given the "WithItems" story
      Then the subtotal is $79.97

    Scenario: Changing a quantity
      Given the "WithItems" story
      When I change the quantity of "Leather bag" to 2
      Then the subtotal is $119.96

  Rule: Shipping is free from $100

    Scenario Outline: Shipping with <quantity> leather bags
      Given the "WithItems" story
      When I change the quantity of "Leather bag" to <quantity>
      Then shipping is <shipping>
      And the total is <total>

      Examples:
        | quantity | shipping | total   |
        |        1 | $5.00    | $84.97  |
        |        3 | Free     | $159.95 |
