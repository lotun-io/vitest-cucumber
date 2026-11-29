Feature: Card checks
  A card is checked before it's paid with: its rules alone, no form (the Storybook example's payment
  form runs the same rules).

  Background:
    Given a card:
      | Name on card | Ada Lovelace        |
      | Card number  | 4242 4242 4242 4242 |
      | Expiry       |               12/40 |
      | CVC          |                 123 |

  Scenario: A card that can be used
    Then the card can be used

  Scenario Outline: A card that can't be used: <error>
    When its "<field>" is "<value>"
    Then the "<field>" shows "<error>"

    Examples:
      | field        | value               | error                           |
      | Name on card |                     | Enter the name on the card      |
      | Card number  | 4242 4242 4242 4241 | Enter a valid card number       |
      | Expiry       |               13/40 | Enter the expiry as MM/YY       |
      | Expiry       |               01/20 | The card has expired            |
      | CVC          |                  12 | Enter the 3-digit security code |
