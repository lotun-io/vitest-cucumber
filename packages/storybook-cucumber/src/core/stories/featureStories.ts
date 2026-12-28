// Storybook: a feature file as a stories module (`docs/content/developers/storybook/stories.mdx`).
// Storybook indexes it (`../preset/indexer.ts`), its preview and its story tests import
// it (the preview's transform, `../preset/previewPlugin.ts`; story tests',
// `../vitest/storyTests.ts`).
//
// The module imports its stories file (`./linkedFeature.ts`), whose meta is its own (Storybook
// composes a story with the meta of the module exporting it), and exports a story per scenario or
// Outline row: the story it runs on spread (its args, render, decorators, loaders), its name and
// tags, its `play` the scenario's steps (`../../worker/feature.ts`' `play`), written here in the
// form Storybook reads from its text (`getUsedProps`): an unmounted scenario's destructures `mount`
// in its parameter, so Storybook doesn't render the story before it, the form a minified build
// keeps (`({mount:e,context:t})`; a body's `const { mount } = context` loses its parameter's
// parentheses, `e=>`, and Storybook finds none). Every play gives the steps Storybook's own context
// (an unmounted one's its `context`: Storybook's, `context.context = context`), never a copy: what
// a step writes on it (`args`) is Storybook's. In Storybook's preview the module's
// `__storybookCucumberFeature` import is the feature itself (`../preset/previewPlugin.ts`).
// The stories file is never transformed: its stories are ordinary stories, listed and tested
// there.
//
// Titles: the module's is the stories file's as Storybook titles it (`./linkedFeature.ts`: its
// pattern's `titlePrefix` included), then `<Feature keyword>: <name>`: a group per feature under
// its component. Each story's own title is its test's place in Vitest's tree (`./placesOf.ts`):
// its rule's name, then its outline's (an example: a story of the outline's component) or its own
// (a scenario: a component of one story of the same name, which Storybook's sidebar shows as the
// story alone); its name its test's.
//
// Ids: the module writes one title, so its meta writes an `id` (the feature's): Storybook's index
// (each entry its own title: `./indexEntries.ts`), its preview (the entry's title) and the addon's
// story tests (the module's title) make the same ids from it. Main only.
import type {
  GherkinDocument,
  Pickle,
} from "@lotun/vitest-cucumber/@cucumber/messages";
import type {
  FeatureSuite,
  FeatureTest,
} from "@lotun/vitest-cucumber/internal/core";
import {
  featureFilePattern,
  stringify,
} from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import { asRelative } from "../../utils/asRelative.ts";
import { slash } from "../../utils/slash.ts";
import { sanitize, Tag } from "../storybook.ts";
import type { ScenarioLink } from "./featureLinks.ts";
import { featureImport } from "./featureRuntimeModule.ts";
import { placesOf } from "./placesOf.ts";
import type { StoriesOf } from "./storiesFile.ts";
import { without } from "./storybookTags.ts";

/** A name as a title's part: a `/` would split it, a `|` splits nothing (the feature's label too). */
const segmentOf = (name: string) => name.replaceAll("/", "|");

/**
 * A rule's, an outline's or a scenario's part of a title: its name, or its keyword, as an unnamed
 * one's, where Storybook's id would have nothing of the name (`???`): the part's id would be its
 * parent's, which Storybook's sidebar throws on, whole.
 */
const titlePartOf = ({ name, keyword }: FeatureSuite | FeatureTest) =>
  segmentOf(sanitize(name) === "" ? keyword : name);

/** `file` without its feature file extension (`cart.feature` → `cart`; `.feature.md` too). */
const featureBase = (file: string) => file.replace(featureFilePattern, "");

/**
 * The group a feature's scenarios are listed in: `<Feature keyword>: <name>`, as written (no name: the
 * file's base name, `featureBase`). A `/` would split Storybook's title: it's
 * a `|`, which splits nothing and which Storybook's story ids have as a `-`, as they have a `/`
 * (its `sanitize`: a Unicode slash would stay in the id).
 */
export const featureLabelOf = (document: GherkinDocument, feature: string) => {
  const { keyword = "Feature", name = "" } = document.feature ?? {};
  const label = `${keyword}: ${name.trim() || path.basename(featureBase(feature))}`;
  return segmentOf(label);
};

/**
 * A scenario's name as its story's export, which Storybook makes the story's id from
 * (`storyNameFromExport`, `toId`; nothing else shows it): its words joined by `_`, so the id has a
 * `-` between them in any script (capitals would tell no digits apart, `1.5` and `15`, nor the words
 * of a script without them). A word is letters, numbers and the marks on them (a vowel sign,
 * an accent typed apart), a mark alone none (an emoji's variation selector). The first `_` lets it
 * start with a digit or be a reserved word (`delete`). Two stories may get one id: the feature's
 * error (`./storyIds.ts`), which is checked before the module is used.
 */
export const exportNameOf = (name: string) => {
  const words = (name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [])
    // A few numbers aren't allowed in a JavaScript name: `²`, `½`, `①`.
    .map((word) => word.replaceAll(/[^\p{ID_Continue}]/gu, ""))
    .filter(Boolean);
  // No word (an emoji alone): `_` would give the story its group's id, which breaks Storybook's
  // sidebar.
  return words.length > 0 ? `_${words.join("_")}` : "Scenario";
};

/**
 * The stories of a feature that can't be made (its parse errors, its links), in story tests: one
 * story alone (its id `…--vitest-cucumber-feature`), hidden by its meta's tags (out of the sidebar,
 * story tests, docs pages and component manifests), nothing of its stories file (no render, args,
 * decorators or loaders: nothing of a broken feature runs, and it's never rendered). No title:
 * Storybook's automatic one, from the feature file's path. So a docs page attached to the feature
 * (`<Meta of={…}>`: Storybook needs its file's first story) still finds it, and only its own file
 * fails (its suite throws the error: `./featureStoriesModule.ts`), not every story test. Storybook's
 * own process has none: its index fails. A feature that can be made has its scenarios' stories
 * alone (one at least: a feature with none is a link error, `./featureLinks.ts`).
 */
export const brokenFeatureStories = [
  `export default { tags: ${stringify(
    [Tag.DEV, Tag.TEST, Tag.AUTODOCS, Tag.MANIFEST].map(without),
  )} };`,
  "export const __storybookCucumberBrokenFeature = {};",
].join("\n");

/** A scenario's story, as the module exports it and Storybook indexes it. */
interface ScenarioStory extends ScenarioLink {
  /** The module's export. */
  export: string;
  /** Its title: its test's place in Vitest's tree, below the feature's. */
  title: string;
  /**
   * Its tags: the story's own, the pickle's (`@tag(<name>)` as `<name>`, Storybook's own among
   * them: `./storybookTags.ts`), then `!autodocs` and `!manifest` (the meta's come with
   * the meta). Last, so they hold whatever the story it runs on is tagged: a scenario's story has
   * no docs page, and Storybook's component manifests list the entries tagged `manifest` by their
   * title's component, where a feature would be a component of its own, with no props and no
   * stories (Storybook 10 read its file as a stories file and failed, losing every component's
   * manifest; 11 lists it empty).
   */
  storyTags: string[];
}

/**
 * The stories module of feature file `feature` (its Gherkin `pickles`, its Vitest `tree`), linked
 * to `storiesFile` (its `stories`, as Storybook reads them; its title, `storiesTitle`) by `links`;
 * its plays the feature's (`featureImport`, which each mode replaces). Its title: the stories file's, then the
 * feature's `label`; each story's, its place below it (`titles`, by export). Its meta: the stories
 * file's (`metaOf`, its parameters among it), its `id` the feature title's (Storybook's
 * `sanitize`).
 */
export const featureStoriesOf = ({
  feature,
  pickles,
  tree,
  storiesFile,
  storiesTitle,
  stories,
  links,
  label,
}: {
  feature: string;
  pickles: readonly Pickle[];
  tree: FeatureSuite;
  storiesFile: string;
  storiesTitle: string;
  stories: StoriesOf;
  links: readonly ScenarioLink[];
  /** Its label (`featureLabelOf`). */
  label: string;
}) => {
  const title = `${storiesTitle}/${label}`;
  const places = placesOf(tree, pickles);
  const scenarios: ScenarioStory[] = links.map((link) => {
    const place = places.get(link.line);
    const suites = (place?.suites ?? []).map(titlePartOf);
    // A scenario's part of its title (an example has none: its title ends at its outline), and
    // its story's name: the same text, so the sidebar shows the story alone.
    const scenarioPart =
      place && !place.isExample ? titlePartOf(place.test) : undefined;
    const name = scenarioPart ?? place?.test.name ?? link.name;
    // Its rule's name (an example's place ends at its outline, left out: its name is the outline's).
    const rule = place?.isExample ? suites.slice(0, -1) : suites;
    return {
      ...link,
      // From its rule's name and its own as shown (an unnamed scenario's `Scenario`, an unnamed
      // Outline's row's `Example`, an unnamed rule's `Rule`): its id theirs, as its title has them
      // (the same name in two rules, two stories).
      export: exportNameOf([...rule, name].join(" ")),
      name,
      title: [
        title,
        ...suites,
        ...(scenarioPart === undefined ? [] : [scenarioPart]),
      ].join("/"),
      storyTags: [
        ...(stories.tags[link.exportName] ?? []),
        ...link.tags,
        without(Tag.AUTODOCS),
        without(Tag.MANIFEST),
      ],
    };
  });
  // An import's path: relative, or it would be a package's (`.design/…` too).
  const relative = asRelative(
    slash(path.relative(path.dirname(feature), storiesFile)),
  );
  const json = stringify;
  const code = [
    `import * as __storybookCucumberStories from ${json(relative)};`,
    `import __storybookCucumberFeature from ${json(featureImport)};`,
    "export default {",
    "  ...__storybookCucumberFeature.metaOf(__storybookCucumberStories),",
    `  id: ${json(sanitize(title))},`,
    `  title: ${json(title)},`,
    `  tags: ${json(stories.metaTags)},`,
    "};",
    // Its scenarios' stories alone, none of the feature's own (a story that's never meant to
    // render). A docs page about the feature gives its own title, the
    // feature's (`<Meta title="<stories title>/<label>" />`): attached to it (`<Meta of={…}>`),
    // Storybook would list it at the first scenario (it takes its file's first story's title).
    ...scenarios.map(
      ({
        export: exportName,
        exportName: story,
        name,
        storyTags,
        line,
        unmounted,
      }) =>
        [
          `export const ${exportName} = {`,
          `  ...__storybookCucumberFeature.storyOf(__storybookCucumberStories[${json(story)}]),`,
          `  name: ${json(name)},`,
          `  tags: ${json(storyTags)},`,
          unmounted
            ? `  play: ({ mount, context }) => __storybookCucumberFeature.play(${String(line)}, context),`
            : `  play: (context) => __storybookCucumberFeature.play(${String(line)}, context),`,
          "};",
        ].join("\n"),
    ),
  ].join("\n");
  const titles = Object.fromEntries(
    scenarios.map((scenario) => [scenario.export, scenario.title]),
  );
  return { code, title, scenarios, titles };
};
