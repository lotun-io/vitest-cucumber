Feature: Vitest's test context in a Storybook project, through the World

  Background:
    Given the stories of "src/Button.stories.tsx"

  Scenario: A step annotates its scenario's test
    Given the "Primary" story
    When a step annotates the test with "the cart as it ended"
    Then the scenario's test has the annotation "the cart as it ended"

  Scenario: The World's signal is its scenario test's
    Given the "Primary" story
    Then the World's signal is the scenario test's, not aborted
