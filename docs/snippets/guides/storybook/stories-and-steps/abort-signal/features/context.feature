Feature: The story's abort signal, through the World

  Background:
    Given the stories of "src/Button.stories.tsx"

  Scenario: The World's signal is its story's
    Given the "Primary" story
    Then the World's signal is the story's, not aborted
