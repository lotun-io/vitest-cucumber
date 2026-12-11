---
"@lotun/storybook-cucumber": patch
---

Docs pages show their features with a docs block, `<Features />` from `@lotun/storybook-cucumber/blocks`, in your docs template after Storybook's own page:

```tsx
import { Features } from "@lotun/storybook-cucumber/blocks";
import { DocsPage } from "@storybook/addon-docs/blocks";

const preview: Preview = {
  tags: ["autodocs"],
  parameters: {
    docs: {
      page: () => (
        <>
          <DocsPage />
          <Features />
        </>
      ),
    },
  },
};
```

It shows the Gherkin of each feature whose scenarios run on the page's stories file, highlighted in every Gherkin language, and follows the feature files as you save them in `storybook dev`. Its heading is "Behavior"; `title` changes it: a string, an element drawn as it is, or `false` for none. It needs `@storybook/addon-docs`. React is a dependency of the addon, in the same range as `@storybook/addon-docs`.
