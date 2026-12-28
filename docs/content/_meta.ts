export default {
  index: "Introduction",
  "getting-started": "Getting started",
  modes: "Modes",
  guides: "Guides",
  // Its packages listed without it, their addresses still under `/packages`.
  packages: { title: "Packages", display: "children" },
  // The old addresses of the pages now under `/packages/vitest`: kept for links to them, not listed.
  reference: { display: "hidden" },
  examples: "Examples",
  community: "Community",
  // The other site (`docs/components/site.tsx`), a link in the header. Not named `developers`: Nextra
  // would take it for that folder, which isn't in this menu.
  "developers-site": { title: "Developers", type: "page", href: "/developers" },
  // An old address: each package's changelog is under `/packages/<package>/changelog`. Not listed.
  changelog: { display: "hidden" },
};
