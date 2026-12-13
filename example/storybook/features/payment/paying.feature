Feature: Paying
  A card is checked before it can be paid with; PayPal needs no card.

  Background:
    Given the stories of "src/components/Payment.stories.tsx"
    And a card:
      | Name on card | Ada Lovelace        |
      | Card number  | 4242 4242 4242 4242 |
      | Expiry       | 12/40               |
      | CVC          |                 123 |

  Scenario: Paying by card
    Given the "Default" story
    When I pay by card
    Then it was paid by the card ending 4242

  Scenario Outline: A card that can't be used: <error>
    Given the "Default" story
    When its "<field>" is "<value>"
    Then the "<field>" shows "<error>"
    And I can't pay by card

    Examples:
      | field        | value               | error                           |
      | Name on card |                     | Enter the name on the card      |
      | Card number  | 4242 4242 4242 4241 | Enter a valid card number       |
      | Expiry       | 13/40               | Enter the expiry as MM/YY       |
      | Expiry       | 01/20               | The card has expired            |
      | CVC          |                  12 | Enter the 3-digit security code |

  Scenario: Paying with PayPal
    Given the "Default" story
    When I pay with PayPal
    Then it was paid with PayPal
