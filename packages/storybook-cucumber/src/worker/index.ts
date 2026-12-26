// `@lotun/storybook-cucumber`, the page's (`.storybook/main.ts` uses
// `@lotun/storybook-cucumber/config`: `../core/config.ts`): what support code uses,
// `storybook` (the Storybook steps' placeholders and the running story, an extension for
// `.extend()`: `./storybookExtension.ts`) and its types. Browser-safe.
export {
  storybook,
  type BaseStoryContext,
  type StorybookWorld,
} from "./storybookExtension.ts";
