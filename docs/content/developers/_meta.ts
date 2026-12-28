// The developers' site (`docs/components/site.tsx`): how to work on the repository, how each package
// works inside, for people and their AI agents. Published at `/developers`.
const collapsed = { collapsed: true };

export default {
  // The other site, a link in the header.
  "docs-site": { title: "Docs", type: "page", href: "/" },
  index: "Overview",
  setup: "Setup and commands",
  debugging: "Debugging",
  repository: "Repository",
  "open-work": "Open work",
  issues: "Upstream issues",
  words: "Words",
  // Closed in the menu until one of their pages is open.
  vitest: { title: "@lotun/vitest-cucumber", theme: collapsed },
  storybook: { title: "@lotun/storybook-cucumber", theme: collapsed },
  runtime: { title: "@lotun/cucumber-runtime", theme: collapsed },
};
