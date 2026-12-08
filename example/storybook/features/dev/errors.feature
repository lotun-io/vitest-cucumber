# TEMPORARY (dev only, remove with `src/dev/`): failing on purpose, to see how Storybook's UI shows
# each kind of error.
Feature: Errors
  How Storybook shows a scenario's errors: one, several, an AggregateError, a thrown string.

  Background:
    Given the stories of "src/dev/Errors.stories.tsx"

  Scenario: One failing step
    Given the "Plain" story
    When a step fails

  @dev-failing-after
  Scenario: A failing step and a failing After hook
    Given the "Plain" story
    When a step fails

  Scenario: A step's AggregateError
    Given the "Plain" story
    When a step throws an AggregateError

  Scenario: A step throwing a string
    Given the "Plain" story
    When a step throws a string
