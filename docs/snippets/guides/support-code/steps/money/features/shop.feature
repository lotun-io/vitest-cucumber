Feature: Shop

  Scenario: A total
    Given a "Bamboo case" costing $12.50
    And a "Leather bag" costing $30
    Then the total is $42.50
