import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { docsPages } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a docs page whose template has `<Features />` shows its stories file's features, in their paths' order, highlighted as the parser read them, in the project's dialect, under the block's title (\"Behavior\" unless given, a string a heading, an element as it is, none for a falsy one)",
  modes: ["storybook-ui-build", "storybook-ui-dev"],
  config: docsPages,
  files: project({
    "features/button.feature": `
@ui
Feature: Button
  A button says its label.

  # The button's label

  Background:
    Given the stories of "src/Button.stories.ts"

  Rule: Labels
    Scenario: Primary
      The primary button.

      Given the "Primary" story
      Then the button says "Primary"

    Scenario Outline: Secondary as <label>
      Given the "Secondary" story
      Then the button says "<label>"

      Examples:
        | label     |
        | Secondary |
`,
    "features/clicks.feature": `
Feature: Clicks

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Clicked
    Given the "Primary" story
    When I click it with:
      """text
      twice
      """
`,
    "features/other.feature": `
# language: sk
Požiadavka: Iné

  Pozadie:
    Pokiaľ the stories of "src/Other.stories.ts"

  Scenár: Primárny
    Pokiaľ the "Primary" story
    Tak the button says "Other"
`,
    "src/Other.stories.ts": `
import { Features } from "@lotun/storybook-cucumber/blocks";
import { DocsPage } from "@storybook/addon-docs/blocks";
import { createElement, Fragment } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Other",
  render: (args: { label: string }) => createElement(Button, args),
  args: { label: "Other" },
  parameters: {
    docs: {
      page: () =>
        createElement(
          Fragment,
          null,
          createElement(DocsPage),
          createElement(Features, {
            title: createElement("h3", null, "Správanie"),
          }),
        ),
    },
  },
};

export const Primary = {};
`,
    "features/plain.feature": `
Feature: Plain

  Background:
    Given the stories of "src/Plain.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Plain"
`,
    "src/Plain.stories.ts": `
import { Features } from "@lotun/storybook-cucumber/blocks";
import { DocsPage } from "@storybook/addon-docs/blocks";
import { createElement, Fragment } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Plain",
  render: (args: { label: string }) => createElement(Button, args),
  args: { label: "Plain" },
  parameters: {
    docs: {
      page: () =>
        createElement(
          Fragment,
          null,
          createElement(DocsPage),
          createElement(Features, { title: false }),
        ),
    },
  },
};

export const Primary = {};
`,
  }),
  expect: [
    expect.storybook.ui(
      expect.docs("button--docs", [
        `
{type tag:@ui}
{keyword:Feature}: Button
  A button says its label.

{comment:  # The button's label}

  {keyword:Background}:
    {keyword:Given }the stories of "src/Button.stories.ts"

  {keyword:Rule}: Labels
    {keyword:Scenario}: Primary
      The primary button.

      {keyword:Given }the "Primary" story
      {keyword:Then }the button says "Primary"

    {keyword:Scenario Outline}: Secondary as <label>
      {keyword:Given }the "Secondary" story
      {keyword:Then }the button says "{variable:<label>}"

      {keyword:Examples}:
        | {property:label}     |
        | {string:Secondary} |
`,
        `
{keyword:Feature}: Clicks

  {keyword:Background}:
    {keyword:Given }the stories of "src/Button.stories.ts"

  {keyword:Scenario}: Clicked
    {keyword:Given }the "Primary" story
    {keyword:When }I click it with:
      {string:"""}{type tag:text}
      {string:twice}
      {string:"""}
`,
      ]),
      expect.docs(
        "other--docs",
        [
          `
# language: sk
{keyword:Požiadavka}: Iné

  {keyword:Pozadie}:
    {keyword:Pokiaľ }the stories of "src/Other.stories.ts"

  {keyword:Scenár}: Primárny
    {keyword:Pokiaľ }the "Primary" story
    {keyword:Tak }the button says "Other"
`,
        ],
        "Správanie",
      ),
      expect.docs(
        "plain--docs",
        [
          `
{keyword:Feature}: Plain

  {keyword:Background}:
    {keyword:Given }the stories of "src/Plain.stories.ts"

  {keyword:Scenario}: Primary
    {keyword:Given }the "Primary" story
    {keyword:Then }the button says "Plain"
`,
        ],
        false,
      ),
    ),
  ],
});
