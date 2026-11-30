Feature: Paying
  A card is checked before it's paid with; PayPal needs no card.

  Background:
    Given the stories of "src/components/Payment.stories.tsx"

  @tag(smoke)
  Scenario: Paying by card
    Given the "Default" story
    When I fill in the card:
      | Name on card | Ada Lovelace        |
      | Card number  | 4242 4242 4242 4242 |
      | Expiry       |               12/40 |
      | CVC          |                 123 |
    And I click the "Pay $84.97" button
    Then it was paid by the card ending 4242

  Scenario Outline: A card that can't be used: <error>
    Given the "Default" story
    When I fill in the card:
      | Name on card | Ada Lovelace        |
      | Card number  | 4242 4242 4242 4242 |
      | Expiry       |               12/40 |
      | CVC          |                 123 |
    And I change the "<field>" to "<value>"
    And I click the "Pay $84.97" button
    Then the "<field>" shows "<error>"
    And nothing was paid

    Examples:
      | field        | value               | error                           |
      | Name on card |                     | Enter the name on the card      |
      | Card number  | 4242 4242 4242 4241 | Enter a valid card number       |
      | Expiry       |               13/40 | Enter the expiry as MM/YY       |
      | Expiry       |               01/20 | The card has expired            |
      | CVC          |                  12 | Enter the 3-digit security code |

  Scenario: Paying with PayPal
    Given the "Default" story
    When I choose PayPal
    Then I don't see the "Card number"
    When I click the "Continue with PayPal" button
    Then it was paid with PayPal
