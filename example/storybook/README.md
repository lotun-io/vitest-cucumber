# Storybook example

A React + Vite Storybook project, on [Chakra UI](https://chakra-ui.com), where feature files are
stories. The feature files are in `features/`, as in any Cucumber project, and Storybook's `stories`
lists them: each is a stories file of its own, a story for each scenario and Outline row, on the
stories file its Background names from the project's root (`Given the stories of
"src/components/Cart.stories.tsx"`), on the story its step names (`Given the "Empty" story`). Each
story renders as usual, and its play runs the scenario's steps.

The same stories run in three places:

- **Vitest**, with Storybook's Vitest addon: `pnpm test`.
- **Storybook's UI**: `pnpm storybook`. Each scenario's steps show in the Interactions panel.
- **A static build**: `pnpm build-storybook`.

## Run it

```sh
pnpm install
pnpm test          # every story as a Vitest test
pnpm test:smoke    # only the stories tagged smoke (`@tag(smoke)`)
pnpm storybook     # Storybook's UI on http://localhost:6006
```

## What's in it

| Component | Its stories | Its features | What they show |
| --- | --- | --- | --- |
| A shopping cart, our own on Chakra UI's components | [`Cart.stories.tsx`](src/components/Cart.stories.tsx): `Empty`, `WithItems` | [`features/cart/`](features/cart/) | Pricing rules (a subtotal, shipping free from $100) as an Outline, changing a line's quantity and removing it as a user does (Chakra's `NumberInput`, `within` a line), a spy of the meta's `args` (`onCheckout: fn()`) checked with what it was called with, an unmounted story mounted by a step with args of its own, as JSON in a doc string (`I mount the story with the args:`, any story's), a plain tag, `@tag(smoke)`. |
| A card payment, our own on Chakra UI's components | [`Payment.stories.tsx`](src/components/Payment.stories.tsx): `Default` | [`features/payment/`](features/payment/) | A form filled from a data table (`rowsHash`), each rule a row of an Outline (a card number's checksum, an expiry's format and date, a CVC), its error read as the field's accessible description, a radio card choosing PayPal, a spy checked with what it was paid with, or that nothing was. The rules are a module of their own ([`payment.ts`](src/components/payment.ts)), no UI. |

Each stories file's docs page (autodocs) lists its stories, then its features under "Behavior": the
features that run on it, as highlighted Gherkin.

## Setup

- [`.storybook/main.ts`](.storybook/main.ts): the feature files in `stories`, and the plugin in
  `addons`, next to `@storybook/addon-vitest`: `cucumber({ import: ["features/**/*.ts"] })` from
  `@lotun/vitest-cucumber/storybook/node`, with its options, for Storybook and its story tests.
  `import` lists the support code (steps, the World).
- [`.storybook/preview.tsx`](.storybook/preview.tsx): Chakra's provider around every story, and
  autodocs for every stories file, with the docs page below as its template.
- [`.storybook/DocsPage.tsx`](.storybook/DocsPage.tsx): that docs page, Storybook's own template
  with a `Features` block after it (`featuresOf`: the features that run on the page's stories file),
  and Gherkin highlighting (`SyntaxHighlighter.registerLanguage`).
- [`vite.config.ts`](vite.config.ts): the Vitest project of Storybook's addon, without `cucumber()`
  (the addon gives it the plugin). `api.allowWrite` keeps the data of attachments. With `TAGS` set,
  only stories with those tags run (`test:smoke`).

## The support code

[`features/`](features/) holds the support code too, as `import` in `.storybook/main.ts` lists it
(`features/**/*.ts`): the step definitions in [`features/steps/`](features/steps/), the World in
[`features/support/`](features/support/). The Storybook steps
([`features/steps/stories.ts`](features/steps/stories.ts)) link a feature to its stories file and a
scenario to its story with the plugin's placeholders (`{storybook:story}`); their code does nothing.
Storybook has already rendered the story when its steps run, so steps don't render anything (but an
unmounted story's, which a step mounts). They use the running story's context (`canvas`,
`userEvent`, `args`) through the World:

```ts
// features/support/world.ts
import { setWorldConstructor, World } from "@cucumber/cucumber";
import { story } from "@lotun/vitest-cucumber/storybook";
import type { StoryContext } from "@storybook/react-vite";

export class StoryWorld extends World {
  get story() {
    return story<StoryContext>();
  }
}

setWorldConstructor(StoryWorld);
```

```ts
// features/steps/cart.ts
/** The cart's line of `product`. */
const line = (world: StoryWorld, product: string) =>
  within(world.story.canvas.getByRole("listitem", { name: product }));

When("I remove {string}", async (world: StoryWorld, product: string) => {
  await world.story.userEvent.click(line(world, product).getByRole("button", { name: "Remove" }));
});
```

## Docs

[Storybook mode](https://lotun-io.github.io/vitest-cucumber/modes/storybook) in the plugin's docs.
