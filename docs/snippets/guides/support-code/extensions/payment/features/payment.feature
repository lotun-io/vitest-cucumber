Feature: Payment

  Scenario: Paying by card
    When I pay with Visa 4242
    Then it's paid with Visa 4242
