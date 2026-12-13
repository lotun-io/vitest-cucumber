Feature: Vitest's test context, through the World

  Scenario: A step annotates its scenario's test
    When a step annotates the test with "the cart as it ended"
    Then the scenario's test has the annotation "the cart as it ended"

  Scenario: The World's signal is its scenario test's
    Then the World's signal is the scenario test's, not aborted
