Feature: Shop

  Scenario: Paying
    Given a "Bamboo case" costing $12.50
    And a "Leather bag" costing $30
    When I pay with Visa 4242
    Then the total is $42.50
    And it's paid with Visa 4242
