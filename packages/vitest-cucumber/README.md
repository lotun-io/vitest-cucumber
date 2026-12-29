# <img src="https://raw.githubusercontent.com/lotun-io/vitest-cucumber/main/docs/app/icon.svg" alt="" width="42" height="42" align="absmiddle"> @lotun/vitest-cucumber

Run [Cucumber](https://cucumber.io/) feature files as [Vitest](https://vitest.dev/) tests.

[![npm version](https://img.shields.io/npm/v/@lotun/vitest-cucumber/beta)](https://www.npmjs.com/package/@lotun/vitest-cucumber/v/beta)

[Documentation](https://lotun-io.github.io/vitest-cucumber/) | [Getting Started](https://lotun-io.github.io/vitest-cucumber/getting-started) | [Examples](https://lotun-io.github.io/vitest-cucumber/examples) | [Discord](https://discord.gg/dfJUkmEtAP) | [Discussions](https://github.com/lotun-io/vitest-cucumber/discussions)

## Install

```bash
npm install -D @lotun/vitest-cucumber@beta vitest
```

> Requires Node.js 24, or 26 and later, and Vitest 5.

## Modes

- [Node mode](https://lotun-io.github.io/vitest-cucumber/modes/node): steps run in Vitest's workers. For logic, APIs, services, components in jsdom, driving a browser with Playwright, or steps written for `@cucumber/cucumber`.
- [Browser mode](https://lotun-io.github.io/vitest-cucumber/modes/browser): the same steps run in a real page, with Vitest's browser mode.
- [Storybook](https://lotun-io.github.io/vitest-cucumber/modes/storybook): each scenario is a story on the stories file its feature names (`Given the stories of "src/components/Cart.stories.tsx"`).

## Features

- [Typed support code](https://lotun-io.github.io/vitest-cucumber/#support-code): steps, hooks and their World together in an extension (`createExtension`), which `defineSupport` adds; the World in every step's and hook's first object, everything typed by itself (`When("I remove {string}", ({ world }, product) => …)`)
- [Code written for `@cucumber/cucumber` runs too](https://lotun-io.github.io/vitest-cucumber/guides/support-code/cucumber-compatibility), in node mode, with `cucumberCompatibility("@cucumber/cucumber")`
- [Plain tag names](https://lotun-io.github.io/vitest-cucumber/guides/feature-files#plain-tag-names): `@tag(slow)` is Vitest's and Storybook's tag `slow`, and in Storybook `@tag(!dev)` keeps a scenario out of the sidebar
- [Every scenario, and every row of a Scenario Outline, is a Vitest test](https://lotun-io.github.io/vitest-cucumber/guides/feature-files#how-scenarios-become-tests)
- [Scenarios as Storybook stories](https://lotun-io.github.io/vitest-cucumber/modes/storybook): played in Vitest, in Storybook's UI and in static builds, with [a stories file's features on its docs page](https://lotun-io.github.io/vitest-cucumber/guides/storybook/docs)
- [Cucumber runs inside the browser page](https://lotun-io.github.io/vitest-cucumber/modes/browser): your steps, hooks and World in Chromium, Firefox or WebKit, with Vitest's browser mode
- [Run one scenario by its Gherkin line, by tag or by name](https://lotun-io.github.io/vitest-cucumber/guides/running#filtering)
- [Failures at the step's line in the feature file](https://lotun-io.github.io/vitest-cucumber/guides/results#a-failing-step), and [snippets for undefined steps](https://lotun-io.github.io/vitest-cucumber/guides/results#undefined-pending-and-ambiguous-steps)
- Vitest's [watch mode](https://lotun-io.github.io/vitest-cucumber/guides/running#watch-mode), [parallel runs](https://lotun-io.github.io/vitest-cucumber/guides/running#parallel-runs), [retries](https://lotun-io.github.io/vitest-cucumber/guides/running#retries), [coverage](https://lotun-io.github.io/vitest-cucumber/guides/running#coverage) and reporters

## Example

```ts
// vitest.config.ts
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cucumber({
      // Your step definitions, hooks and World
      import: ["features/support/**/*.ts"],
    }),
  ],
  test: {
    // Your feature files
    include: ["features/**/*.feature"],
  },
});
```

```gherkin
# features/cart.feature
Feature: Cart

  Scenario: Removing a line
    Given a cart with:
      """json
      [
        { "product": "Leather bag", "price": 39.99, "quantity": 1 },
        { "product": "Bamboo case", "price": 19.99, "quantity": 2 }
      ]
      """
    When I remove "Bamboo case"
    Then the cart has 1 item
```

```ts
// features/support/extensions/cart.ts
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

/** Each scenario's World: its cart's lines. */
interface World {
  lines: { product: string; price: number; quantity: number }[];
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => ({ lines: [] }))
    .define(({ Given, When, Then }) => {
      Given("a cart with:", ({ world, step }) => {
        world.lines = JSON.parse(step.docString?.content ?? "[]");
      });

      When("I remove {string}", ({ world }, product) => {
        world.lines = world.lines.filter((line) => line.product !== product);
      });

      Then("the cart has {int} item(s)", ({ world }, count) => {
        const items = world.lines.reduce((sum, line) => sum + line.quantity, 0);
        expect(items).toBe(count);
      });
    }),
);
```

```ts
// features/support/support.ts
import { defineSupport } from "@lotun/vitest-cucumber";
import { cart } from "./extensions/cart.ts";

defineSupport((sb) => sb.extend({ cart }));
```

```bash
$ npx vitest
```

The same cart in every mode, as a project of its own: [Examples](https://lotun-io.github.io/vitest-cucumber/examples).

## Contributing

How to work on the repository, and how the packages work inside: [Developers](https://lotun-io.github.io/vitest-cucumber/developers).

## License

MIT
