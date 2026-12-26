Feature: Mounting an unmounted story

  Background:
    Given the stories of "src/Button.stories.tsx"
    And the unmounted "Primary" story

  Scenario: As it is
    When I mount the story
    Then the button says "Pay"

  Scenario: With args of the scenario's own
    When I mount the story with the args:
      """json
      { "label": "Pay now" }
      """
    Then the button says "Pay now"
