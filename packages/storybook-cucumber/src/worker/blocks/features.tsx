// `<Features />`, the docs block: the features of the docs page's stories file (by its meta's id,
// `useOf("meta")`'s, as main's map keys them: `../../core/project.ts`), a heading (its `title`, as
// Storybook's `<Stories />` takes its own: a string a `<Heading>`, an element drawn as it is;
// "Behavior" unless given, none for a falsy one, `false` or `""`) then each feature's Gherkin as
// written, in their paths' order, highlighted (`./gherkin.ts`), each by addon-docs' `Source`, or by
// the project's own function (its children: the feature and the block's `Source` props); nothing if
// none runs on it. A feature whose plan failed isn't there (the map's, `../../core/project.ts`). In
// `storybook dev` it follows the features as they're saved, without a reload
// (`../preview/features.ts`' `onFeaturesChange`, React's `useSyncExternalStore`). A block of its
// own, not Storybook's replaced through `parameters.docs.components`: undocumented, and the last
// one to set it wins. `./gherkin.ts` is imported with it, never lazily: our language has to be
// registered before `Source` draws. The preview only.
import {
  Heading,
  Source,
  type SourceProps,
  useOf,
} from "@storybook/addon-docs/blocks";
import { type ReactElement, type ReactNode, useSyncExternalStore } from "react";
import type { FeatureSource } from "../../utils/featureSource.ts";
import { featuresOf, onFeaturesChange } from "../preview/features.ts";
import { highlightable } from "./gherkin.ts";
import "./highlighter.ts";
import { sourcePropsOf } from "./sourceProps.ts";

/** A feature on the docs page, as `<Features>`' children get it. */
export interface DocsFeature {
  /** Its path, from the project's root (`src/Header.feature`). */
  uri: string;
  /** Its Gherkin, as written. */
  source: string;
}

/** What `<Features>`' children draw a feature with, instead of the block's own `Source`. */
export type FeatureRender = (
  feature: DocsFeature,
  sourceProps: SourceProps,
) => ReactNode;

/**
 * A feature, by Storybook's `Source` (`sourcePropsOf`) or the project's own function, given the
 * same props: its Gherkin is highlightable before either draws.
 */
const FeatureBlock = ({
  feature,
  render,
}: {
  feature: FeatureSource;
  render: FeatureRender | undefined;
}) => {
  highlightable(feature);
  const sourceProps = sourcePropsOf(feature);
  return render ? (
    <>{render({ uri: feature.uri, source: feature.source }, sourceProps)}</>
  ) : (
    <Source {...sourceProps} />
  );
};

/** `<Features />`' props. */
export interface FeaturesProps {
  /**
   * The heading above the features: a string a `<Heading>`, an element drawn as it is; "Behavior"
   * unless given, none for a falsy one (`false`, `""`).
   */
  title?: ReactElement | string | false;
  /**
   * Draws each feature instead of the block's own `Source`: given the feature and the props the
   * block would give `Source` (its Gherkin as `code`, the addon's Gherkin language, `format:
   * false`), which keep it highlighted when spread on addon-docs' `Source`.
   */
  children?: FeatureRender;
}

/**
 * The features whose scenarios run on the docs page's stories file (its props never optional:
 * React gives a component an object, and `createElement` takes a component's props only so).
 */
export const Features = ({
  title = "Behavior",
  children,
}: FeaturesProps): ReactElement | null => {
  const { preparedMeta } = useOf("meta", ["meta"]);
  const features = useSyncExternalStore(onFeaturesChange, () =>
    featuresOf(preparedMeta.id),
  );
  if (features.length === 0) {
    return null;
  }
  return (
    <>
      {title &&
        (typeof title === "string" ? <Heading>{title}</Heading> : title)}
      {features.map((feature) => (
        <FeatureBlock key={feature.uri} feature={feature} render={children} />
      ))}
    </>
  );
};
