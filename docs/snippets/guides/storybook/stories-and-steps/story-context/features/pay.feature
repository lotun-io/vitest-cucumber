Feature: Paying, through the story's context

  Background:
    Given the stories of "src/Button.stories.tsx"

  Scenario: Paying
    Given the "Primary" story
    When I pay
    Then the story's onClick was called
