// `<Features />`, the docs block: the features of the docs page's stories file (its meta's
// `parameters.fileName`), a heading (its `title`, as Storybook's `<Stories />` takes its own: a
// string a `<Heading>`, an element drawn as it is; "Behavior" unless given, none for a falsy one,
// `false` or `""`) then each feature's Gherkin as written, in their paths' order, highlighted
// (`./gherkin.ts`); nothing if none runs on it. A feature whose plan failed isn't
// there (the map's, `../../core/project.ts`; the user's call 2026-12-11). In `storybook dev` it
// follows the features as they're saved, without a reload (`../preview/features.ts`'
// `onFeaturesChange`, React's `useSyncExternalStore`). Storybook's preview only.
import { Heading, Source, useOf } from "@storybook/addon-docs/blocks";
import {
  type ComponentProps,
  type ReactElement,
  useSyncExternalStore,
} from "react";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { featuresOf, onFeaturesChange } from "../preview/features.ts";
import { gherkinLanguage, highlightable } from "./gherkin.ts";
import "./highlighter.ts";

/** A feature as Storybook's `Source` draws it: its text, the addon's Gherkin language. */
const FeatureSourceBlock = ({ feature }: { feature: FeatureSource }) => {
  highlightable(feature);
  // The language is registered (`./highlighter.ts`): `Source`'s type lists Storybook's own only.
  const props = {
    code: feature.source,
    language: gherkinLanguage,
    format: false,
  } as unknown as ComponentProps<typeof Source>;
  return <Source {...props} />;
};

/** `<Features />`' props. */
export interface FeaturesProps {
  /**
   * The heading above the features: a string a `<Heading>`, an element drawn as it is; "Behavior"
   * unless given, none for a falsy one (`false`, `""`).
   */
  title?: ReactElement | string | false;
}

/** The features whose scenarios run on the docs page's stories file. */
export const Features = ({
  title = "Behavior",
}: FeaturesProps = {}): ReactElement | null => {
  const { preparedMeta } = useOf("meta", ["meta"]);
  const storiesFile = String(preparedMeta.parameters["fileName"]);
  const features = useSyncExternalStore(onFeaturesChange, () =>
    featuresOf(storiesFile),
  );
  if (features.length === 0) {
    return null;
  }
  return (
    <>
      {title &&
        (typeof title === "string" ? <Heading>{title}</Heading> : title)}
      {features.map((feature) => (
        <FeatureSourceBlock key={feature.fileName} feature={feature} />
      ))}
    </>
  );
};
