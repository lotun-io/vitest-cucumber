// The addon's entries, their values exported again: the addon entry with its options (the plugin's
// `CucumberOptions`), the addon's extension, the support built on it and one whose World holds the
// story (`BaseStoryContext`, the extension's World), and the docs block in a docs page template, as
// a project writes one (with addon-docs' `DocsPage` and `Source`, which also has TypeScript resolve
// addon-docs from the project: under pnpm, a type of a package the project never imports itself,
// here the block's children's `SourceProps`, can't be named, TS2883), its props. Not `/preview`:
// its `cucumber()` returns a type of Storybook's, which a project that has Storybook through the
// addon alone can't name either.
import { storybook } from "@lotun/storybook-cucumber";
import {
  type FeatureRender,
  Features,
  type FeaturesProps,
} from "@lotun/storybook-cucumber/blocks";
import { cucumber } from "@lotun/storybook-cucumber/config";
import { defineSupport } from "@lotun/vitest-cucumber";
import { DocsPage, Source } from "@storybook/addon-docs/blocks";
import { createElement, Fragment } from "react";

export const addon = cucumber({ import: ["../features/**/*.ts"] });
export const addonOptions = addon.options;
export const extension = storybook;
export const storySupport = defineSupport((sb) => sb.extend({ storybook }));
export const { Given: storyGiven } = storySupport;
export const storyWorldSupport = defineSupport((sb) =>
  sb.extend({ storybook }).world(({ extensions }) => ({
    story: extensions.storybook.story(),
    storybook: extensions.storybook,
  })),
);
export const features = Features;
export const docsPage = () =>
  createElement(
    Fragment,
    null,
    createElement(DocsPage),
    createElement(Features, {
      children: (feature, sourceProps) =>
        createElement(
          "div",
          { title: feature.uri },
          createElement(Source, { ...sourceProps, dark: true }),
        ),
    }),
  );
export const featuresChildren = (props: FeaturesProps) => props.children;
export const featureSourceProps = (
  ...[, sourceProps]: Parameters<FeatureRender>
) => sourceProps;
