import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The error features/requests.feature fails with. */
const error = `[@lotun/storybook-cucumber] feature file has scenarios with the same story id
  - Scenario: "HTTP request" and Scenario: "Http request!" have the same story id "button-feature-requests--http-request", rename one of them
    features/requests.feature:6
    features/requests.feature:9`;

export default testCase({
  name: "two scenarios whose names give one story id fail their feature at both",
  files: project({
    "features/requests.feature": `
Feature: Requests

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: HTTP request
    Given the "Primary" story

  Scenario: Http request!
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(expect.fileError("features/requests.feature", error)),
    expect.storybook.build(expect.buildFailed(error)),
  ],
});
