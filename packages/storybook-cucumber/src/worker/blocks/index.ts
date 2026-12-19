// `@lotun/storybook-cucumber/blocks`: Storybook docs blocks, for a project's own docs page template
// (`.storybook/preview`'s `parameters.docs.page`): `<Features />`, the page's stories file's
// features. Only this entry imports React (the addon's dependency, in addon-docs' range: one copy
// with the React addon-docs renders a docs page in) and `@storybook/addon-docs` (an optional
// peer). Storybook's preview only (dev and static builds).
export {
  Features,
  type DocsFeature,
  type FeatureRender,
  type FeaturesProps,
} from "./features.tsx";
