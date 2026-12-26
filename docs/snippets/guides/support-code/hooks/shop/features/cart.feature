Feature: Cart

  @gift
  Scenario: A gift
    Then the cart has 1 item

  @gift @slow
  Scenario: A slow gift
    Then the cart has 0 items

  Scenario: No gift
    Then the cart has 0 items
