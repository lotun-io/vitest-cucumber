export default {
  // `.feature` files: Cucumber's own formatting, as its VS Code extension writes them.
  plugins: ["prettier-plugin-organize-imports", "./prettier.gherkin.ts"],
  overrides: [
    {
      // The Introduction's pairs: Cucumber's side on as few lines as the plugin's, as it shows.
      files: "docs/snippets/introduction/**",
      options: { printWidth: 100 },
    },
  ],
};
