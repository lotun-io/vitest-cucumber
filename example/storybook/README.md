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
pnpm test                     # every story as a Vitest test
pnpm test --tagsFilter cart   # only the cart's scenarios (`@tag(cart)`)
pnpm storybook                # Storybook's UI on http://localhost:6006
```

## What's in it

| Component                                          | Its stories                                                                 | Its features                             | What they show                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A shopping cart, our own on Chakra UI's components | [`Cart.stories.tsx`](src/components/Cart.stories.tsx): `Empty`, `WithItems` | [`features/cart/`](features/cart/)       | Pricing rules (a subtotal, shipping free from $100) as an Outline, changing a line's quantity and removing it as a user does (Chakra's `NumberInput`, `within` a line), a spy of the meta's `args` (`onCheckout: fn()`) checked with what it was called with, an unmounted story mounted by a step with args of its own, as JSON in a doc string (`I mount the story with the args:`, any story's), a plain tag on each feature, `@tag(cart)`. |
| A card payment, our own on Chakra UI's components  | [`Payment.stories.tsx`](src/components/Payment.stories.tsx): `Default`      | [`features/payment/`](features/payment/) | A form filled from a data table (`rowsHash`), each rule a row of an Outline (a card number's checksum, an expiry's format and date, a CVC), its error read as the field's accessible description, a radio card choosing PayPal, a spy checked with what it was paid with, or that nothing was. The rules are a module of their own ([`payment.ts`](src/components/payment.ts)), no UI.                                          |

## Setup

- [`.storybook/main.ts`](.storybook/main.ts): the feature files in `stories`, and the plugin in
  `addons`, next to `@storybook/addon-vitest`: `cucumber({ import: ["../features/support/**/*.ts"] })` from
  `@lotun/storybook-cucumber/config`, with its options, for Storybook and its story tests.
  `import` lists the support code (steps, the World), from `.storybook/` as `stories` does.
- [`.storybook/preview.tsx`](.storybook/preview.tsx): Chakra's provider around every story, and
  autodocs for every stories file.
- [`vite.config.ts`](vite.config.ts): the Vitest project of Storybook's addon, without `cucumber()`
  (the addon gives it the plugin). `api.allowWrite` keeps the data of attachments.

## The support code

[`features/support/`](features/support/) holds the support code, as `import` in `.storybook/main.ts`
lists it: a group of steps in each file of
[`features/support/extensions/`](features/support/extensions/), an extension with its own World, and
[`support.ts`](features/support/support.ts), which adds them to the project:

```ts
// features/support/support.ts
defineSupport((sb) => sb.extend({ buttons, cart, payment }));
```

The Storybook steps ([`story.ts`](features/support/extensions/story.ts)) link a feature to its
stories file and a scenario to its story with the addon's placeholders (`{storybook:story}`, which
`.extend({ storybook })` defines); their code does nothing. Its World is the running story:

```ts
// features/support/extensions/story.ts
export const story = createExtension((eb) =>
  eb
    // The addon's extension: the placeholders (`{storybook:story}`, …) and the running story.
    .extend({ storybook })
    .world(({ extensions }): World => ({
      story: extensions.storybook.story<StoryContext>(),
    }))
    .define(({ Given, When }) => {
      Given("the stories of {storybook:storiesFile}", () => {});
      Given("the {storybook:story} story", () => {});
      // …
    }),
);
```

Storybook has already rendered the story when its steps run, so steps don't render anything (but an
unmounted story's, which a step mounts). The other groups extend `story`, and use the running story's
context (`canvas`, `userEvent`, `args`) through their World:

```ts
// features/support/extensions/cart.ts
export const cart = createExtension((eb) =>
  eb
    // Its World is the story's: `world.story`.
    .extend({ story })
    .world(({ extensions }) => extensions.story)
    .define(({ When, Then }) => {
      When("I remove {string}", async ({ world }, product) => {
        await world.story.userEvent.click(
          line(world.story, product).getByTestId("cart-line-remove"),
        );
      });
      // …
    }),
);
```

## Docs

[Storybook mode](https://lotun-io.github.io/vitest-cucumber/modes/storybook) in the plugin's docs.
