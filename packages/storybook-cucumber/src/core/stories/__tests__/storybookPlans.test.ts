import {
  createFeaturePlans,
  type FileChange,
  isFeatureFile,
} from "@lotun/vitest-cucumber/internal/core";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, expect, test } from "vitest";
import { slash } from "../../../utils/slash.ts";
import { indexingError } from "../../preset/indexingError.ts";
import type { PreviewTags } from "../previewTags.ts";
import { createStorybookPlans } from "../storybookPlans.ts";
import { csfIndexers } from "./csfIndexer.ts";

const root = mkdtempSync(path.join(tmpdir(), "storybook-plans-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** A plan's error as Storybook shows it (the indexer's text: its places from `root`). */
const textOf = (error: Error) => indexingError(error, root).message;

const file = (name: string, content: string) => {
  const id = slash(path.join(root, name));
  mkdirSync(path.dirname(id), { recursive: true });
  writeFileSync(id, content);
  return id;
};

const stories = (name: string, exports: string[]) =>
  file(
    name,
    `export default { title: "T" };\n${["Default", ...exports].map((story) => `export const ${story} = {};`).join("\n")}\n`,
  );

/** The project's Storybook steps: always there (every Storybook feature names its stories file and story). */
const storybookSteps = file(
  "support/storybook.ts",
  [
    `Given("the {storybook:story} story", () => {});`,
    `Given("the stories of {storybook:storiesFile}", () => {});`,
  ].join("\n"),
);

/**
 * A feature `name`, its Background naming `storiesFile`, then `scenarios` (one on the story
 * `Default`, which `stories` always writes).
 */
const linked = (
  name: string,
  storiesFile: string,
  scenarios = '  Scenario: s\n    Given the "Default" story\n',
) =>
  `Feature: ${name}\n  Background:\n    Given the stories of "${storiesFile}"\n${scenarios}`;

/**
 * A project's feature plans and its Storybook plans on them (its support code the `support`
 * folder's, `import`), told a file's event as a host tells them: the feature plans first, then
 * the Storybook plans with their answer.
 */
const project = ({
  previewTags,
  unlisted = [],
  titlePrefix,
}: {
  previewTags?: PreviewTags;
  unlisted?: string[];
  /** The stories files' pattern's `titlePrefix`. */
  titlePrefix?: string;
} = {}) => {
  const plans = createFeaturePlans({
    root: () => root,
    options: { import: ["support"] },
  });
  const counted = { linkedChanges: 0 };
  const storybook = createStorybookPlans({
    plans,
    root: () => root,
    // Every feature file here one of Storybook's stories (a title: a `stories` pattern matches
    // it) but those `unlisted`; every stories file here writes its title, given back as
    // Storybook titles it (after `titlePrefix`).
    titleOf: (file, userTitle) =>
      Promise.resolve(
        isFeatureFile(file)
          ? unlisted.includes(slash(file))
            ? undefined
            : "Listed"
          : userTitle && [titlePrefix, userTitle].filter(Boolean).join("/"),
      ),
    indexers: csfIndexers,
    ...(previewTags && { previewTags }),
    onLinkedFeaturesChanged: () => {
      counted.linkedChanges += 1;
    },
  });
  return {
    plans,
    storybook,
    counted,
    /** What `file`'s event leaves for the host to do. */
    fileChanged: async (type: FileChange, file: string) => {
      const { supportFilesChanged } = await plans.onFileChange(type, file);
      return {
        supportFilesChanged,
        staleFeatures: await storybook.onFileChange(
          type,
          file,
          supportFilesChanged,
        ),
      };
    },
  };
};

/** Nothing left for the host. */
const nothing = {
  supportFilesChanged: false,
  staleFeatures: [],
};

test("storybookPlanOf: its stories file's meta's id, as Storybook's preview makes it (its literal `id`, else its title's)", async () => {
  file(
    "src/Titled.stories.ts",
    'export default { title: "Shop/My Cart" };\nexport const Default = {};\n',
  );
  file(
    "src/Ided.stories.ts",
    'export default { title: "Shop/Other", id: "My Own" };\nexport const Default = {};\n',
  );
  const titled = file(
    "src/Titled.feature",
    linked("Titled", "./Titled.stories.ts"),
  );
  const ided = file("src/Ided.feature", linked("Ided", "./Ided.stories.ts"));
  const { storybook } = project();
  const idOf = async (feature: string) => {
    const plan = await storybook.storybookPlanOf(feature);
    return "error" in plan ? textOf(plan.error) : plan.stories.storiesFileId;
  };
  expect(await idOf(titled)).toBe("shop-my-cart");
  expect(await idOf(ided)).toBe("my-own");
});

test("under a `titlePrefix`: the stories file's full title, its meta's id and its entries' titles (the feature file's own pattern's prefix never applies)", async () => {
  file(
    "prefixed/Cart.stories.ts",
    'export default { title: "Shop/My Cart" };\nexport const Default = {};\n',
  );
  const id = file("prefixed/Cart.feature", linked("Cart", "./Cart.stories.ts"));
  const { storybook } = project({ titlePrefix: "App" });
  const plan = await storybook.storybookIndexPlanOf(id);
  expect(
    "error" in plan
      ? textOf(plan.error)
      : {
          id: plan.stories.storiesFileId,
          titles: plan.indexEntries.map(({ title }) => title),
        },
  ).toEqual({
    id: "app-shop-my-cart",
    titles: ["App/Shop/My Cart/Feature: Cart/s"],
  });
});

test("storybookPlanOf: a feature on its stories file: its plan from the parts as read, until one is read again", async () => {
  const id = file("src/Login.feature", linked("Login", "./Login.stories.ts"));
  const storiesFile = stories("src/Login.stories.ts", ["LogIn"]);
  const { plans, storybook, counted, fileChanged } = project();
  const plan = await storybook.storybookPlanOf(id);
  expect("error" in plan ? textOf(plan.error) : plan.stories.code).toContain(
    'import * as __storybookCucumberStories from "./Login.stories.ts";',
  );
  expect(plan).toMatchObject({ uri: "src/Login.feature" });
  expect(await storybook.storybookPlanOf(id)).toEqual(plan);
  // Linked, both ways; its host told once.
  expect(storybook.links.featuresOf(storiesFile)).toEqual([id]);
  expect(storybook.links.storiesFileOf(id)).toBe(storiesFile);
  expect(counted.linkedChanges).toBe(1);
  // Its stories file broken (no default export), nothing said: the stories as read.
  writeFileSync(storiesFile, "export const LogIn = {};\n");
  expect(await storybook.storybookPlanOf(id)).toEqual(plan);
  // The watcher's event: its feature to take as changed; its plan from the stories read again.
  expect(await fileChanged("change", storiesFile)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  const broken = await storybook.storybookPlanOf(id);
  expect("error" in broken && textOf(broken.error)).toContain(
    `the stories file "./Login.stories.ts" can't be read`,
  );
  expect(counted.linkedChanges).toBe(1);
  // Repaired, nothing said: a read that failed isn't kept, read again at the next ask; the
  // links stay, and a cleared cache (a run's start) reads it again too.
  stories("src/Login.stories.ts", ["LogIn"]);
  expect(await storybook.storybookPlanOf(id)).toEqual(plan);
  plans.cache.clear();
  expect(storybook.links.has(id)).toBe(true);
  expect(await storybook.storybookPlanOf(id)).toEqual(plan);
  // Deleted: forgotten, its host told.
  await fileChanged("unlink", id);
  expect(storybook.links.has(id)).toBe(false);
  expect(counted.linkedChanges).toBe(2);
});

test("a feature that can't be planned is the plugin's failed plan, for Storybook too", async () => {
  const { storybook } = project();
  const unparsed = file("broken.feature", "Not Gherkin\n");
  for (const plan of [
    await storybook.storybookPlanOf(unparsed),
    await storybook.storybookIndexPlanOf(unparsed),
  ]) {
    expect(plan).toMatchObject({
      error: { message: expect.stringContaining("can't be parsed") as string },
    });
  }
  const missing = path.join(root, "missing.feature");
  for (const plan of [
    await storybook.storybookPlanOf(missing),
    await storybook.storybookIndexPlanOf(missing),
  ]) {
    expect(plan).toMatchObject({
      error: {
        message: "[@lotun/storybook-cucumber] missing.feature can't be read",
        cause: { code: "ENOENT" },
      },
    });
  }
});

test("an error a Background's step gives every scenario is listed once", async () => {
  stories("src/Once.stories.ts", ["Primary"]);
  const id = file(
    "src/Once.feature",
    `Feature: Once\n  Background:\n    Given the stories of "./Once.stories.ts"\n    And the "Nope" story\n  Scenario: one\n    Given a step\n  Scenario: two\n    Given a step\n  Scenario: three\n    Given a step\n`,
  );
  const { storybook } = project();
  const plan = await storybook.storybookPlanOf(id);
  const message = "error" in plan ? textOf(plan.error) : "";
  expect(message).toContain('has no story "Nope" (it has Default, Primary)');
  expect(message.match(/has no story "Nope"/g)).toHaveLength(1);
});

test("a feature naming no stories file is stopped by its links' error, and linked to none: a stories file next to it, added, isn't its", async () => {
  const id = file(
    "c.feature",
    '@smoke\nFeature: A\n  @one\n  Scenario: s\n    Given the "Default" story\n',
  );
  const { storybook, fileChanged } = project();
  const plan = await storybook.storybookPlanOf(id);
  expect("error" in plan && textOf(plan.error)).toContain(
    "feature file can't be linked to stories\n  - the feature names no stories file, add a stories file step to its Background\n    c.feature:2",
  );
  expect(storybook.links.has(id)).toBe(true);
  expect(storybook.links.storiesFileOf(id)).toBeUndefined();
  const added = stories("c.stories.ts", ["A"]);
  expect(await fileChanged("add", added)).toEqual(nothing);
  rmSync(added);
});

test("a stories file's event: really changed, or deleted, the features that run on it; with the text it had, or any other file, none", async () => {
  const id = file("watch/Page.feature", linked("Page", "./Page.stories.ts"));
  const other = file(
    "watch/Other.feature",
    linked("Other", "./Other.stories.ts"),
  );
  const storiesFile = stories("watch/Page.stories.ts", ["A"]);
  stories("watch/Other.stories.ts", ["A"]);
  const { storybook, fileChanged } = project();
  await storybook.storybookPlanOf(id);
  await storybook.storybookPlanOf(other);
  /** The feature files out of date after the watcher's event for `name`. */
  const staleAfter = async (event: "add" | "change" | "unlink", name: string) =>
    (await fileChanged(event, path.join(root, name))).staleFeatures;
  // Its stories file with the text it had (touched, or saved as it was): nothing.
  expect(await staleAfter("change", "watch/Page.stories.ts")).toEqual([]);
  // Really edited: its features.
  stories("watch/Page.stories.ts", ["A", "B"]);
  expect(await staleAfter("change", "watch/Page.stories.ts")).toEqual([id]);
  // Any other file changed, or added: none.
  expect(await staleAfter("change", "watch/Page.tsx")).toEqual([]);
  expect(await staleAfter("add", "watch/Page.tsx")).toEqual([]);
  // Its stories file deleted: it; the other doesn't run on it.
  rmSync(storiesFile);
  expect(await staleAfter("unlink", "watch/Page.stories.ts")).toEqual([id]);
  // A feature deleted: forgotten, not out of date.
  rmSync(other);
  expect(await staleAfter("unlink", "watch/Other.feature")).toEqual([]);
  expect(storybook.links.has(id)).toBe(true);
  expect(storybook.links.has(other)).toBe(false);
});

test("storybookIndexPlanOf: its Storybook plan and its index entries, with the titles its module writes; its feature read at each ask", async () => {
  const id = file(
    "index/Login.feature",
    linked(
      "Login",
      "./Login.stories.ts",
      '  Scenario: Sign in\n    Given the "Default" story\n',
    ),
  );
  stories("index/Login.stories.ts", ["LogIn"]);
  const { storybook } = project();
  const plan = await storybook.storybookIndexPlanOf(id);
  const entriesOf = (indexed: typeof plan) =>
    "error" in indexed
      ? textOf(indexed.error)
      : indexed.indexEntries.map(({ exportName, title }) => ({
          exportName,
          title,
        }));
  expect(entriesOf(plan)).toEqual([
    { exportName: "_Sign_in", title: "T/Feature: Login/Sign in" },
  ]);
  // The plan its modules are written from is the one it made.
  expect(plan).toMatchObject(await storybook.storybookPlanOf(id));
  // The file changed, its event not there yet (Storybook's own watcher asks first): read now.
  writeFileSync(
    id,
    linked(
      "Login",
      "./Login.stories.ts",
      '  Scenario: Sign out\n    Given the "Default" story\n',
    ),
  );
  const changed = await storybook.storybookIndexPlanOf(id);
  expect(entriesOf(changed)).toEqual([
    { exportName: "_Sign_out", title: "T/Feature: Login/Sign out" },
  ]);
  // Its other plans are made from the same reading.
  expect(changed).toMatchObject(await storybook.storybookPlanOf(id));
});

test("the Storybook steps: their expressions others, every Storybook feature out of date", async () => {
  const id = file("sb/Card.feature", linked("Card", "./Card.stories.ts"));
  stories("sb/Card.stories.ts", ["A"]);
  const steps = file("support/card.ts", `Given("a step", () => {});\n`);
  const { plans, storybook, fileChanged } = project();
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    uri: "sb/Card.feature",
  });
  expect(await plans.supportFiles()).toEqual([steps, storybookSteps]);
  // A support file's code edited, its Storybook steps the same (none): nothing.
  file("support/card.ts", `Given("a step", () => { /* edited */ });\n`);
  expect(await fileChanged("change", steps)).toEqual(nothing);
  // A Storybook step written in: every Storybook feature.
  const withStep = `Given("a step", () => {});\nGiven("the {storybook:story} card", () => {});\n`;
  file("support/card.ts", withStep);
  expect(await fileChanged("change", steps)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  // A run started since (the cache cleared, nothing asked): the last ones read are still what
  // an event is compared with.
  plans.cache.clear();
  expect(await fileChanged("change", steps)).toEqual(nothing);
  plans.cache.clear();
  file("support/card.ts", withStep.replace("the {", "on the {"));
  expect(await fileChanged("change", steps)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  // Saved as a delete, then an add (an editor's), the file there again by then: the list is the
  // same, the steps read again all the same.
  file("support/card.ts", withStep.replace("the {", "with the {"));
  expect(await fileChanged("unlink", steps)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  expect(await fileChanged("add", steps)).toEqual(nothing);
  // Any other file added, the list the same: the steps aren't read for it (a support file's own
  // event is what says they may be others).
  file("support/card.ts", withStep.replace("the {", "by the {"));
  expect(await fileChanged("add", path.join(root, "sb/Card.tsx"))).toEqual(
    nothing,
  );
  expect(await fileChanged("change", steps)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  // A support file with a Storybook step added: the list another, and the steps.
  const more = file(
    "support/more.ts",
    `Given("the stories of {storybook:storiesFile}", () => {});\n`,
  );
  expect(await fileChanged("add", more)).toEqual({
    supportFilesChanged: true,
    staleFeatures: [id],
  });
  rmSync(more);
  rmSync(steps);
});

test("a feature's stories file: out of date as that file is deleted, and as it's created again (still linked to it)", async () => {
  const id = file(
    "named/Flow.feature",
    linked("Flow", "./parts/Page.stories.ts"),
  );
  const storiesFile = stories("named/parts/Page.stories.ts", ["A"]);
  const { storybook, fileChanged } = project();
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    uri: "named/Flow.feature",
  });
  expect(storybook.links.featuresOf(storiesFile)).toEqual([id]);
  // Deleted: it ran on it.
  rmSync(storiesFile);
  expect((await fileChanged("unlink", storiesFile)).staleFeatures).toEqual([
    id,
  ]);
  const missing = await storybook.storybookPlanOf(id);
  expect("error" in missing && textOf(missing.error)).toContain(
    "doesn't exist",
  );
  // Still linked to the file it names: the file's event concerns it.
  expect(storybook.links.featuresOf(storiesFile)).toEqual([id]);
  stories("named/parts/Page.stories.ts", ["A"]);
  expect((await fileChanged("add", storiesFile)).staleFeatures).toEqual([id]);
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    uri: "named/Flow.feature",
  });
});

test("a feature naming a stories file that isn't there yet: out of date as that file is created, planned on it then", async () => {
  const id = file(
    "later/Flow.feature",
    linked("Flow", "./parts/Page.stories.ts"),
  );
  const storiesFile = slash(path.join(root, "later/parts/Page.stories.ts"));
  const { storybook, fileChanged } = project();
  const missing = await storybook.storybookPlanOf(id);
  expect("error" in missing && textOf(missing.error)).toContain(
    "doesn't exist",
  );
  // Linked to the file it names: the file's event concerns it.
  expect(storybook.links.featuresOf(storiesFile)).toEqual([id]);
  stories("later/parts/Page.stories.ts", ["A"]);
  expect((await fileChanged("add", storiesFile)).staleFeatures).toEqual([id]);
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    uri: "later/Flow.feature",
  });
  // Saved again as it is: nothing.
  expect(await fileChanged("change", storiesFile)).toEqual(nothing);
});

test("a touch changes nothing: a stories file's event with its text as read, and a feature's with its text as read", async () => {
  const id = file("echo/Card.feature", linked("Card", "./Card.stories.ts"));
  const storiesFile = stories("echo/Card.stories.ts", ["A"]);
  const { storybook, fileChanged } = project();
  await storybook.storybookPlanOf(id);
  // The feature edited, its label the same: nothing of the plans' (its own module is its
  // host's, what shows its text too); its stories file's event, its text as read (a touch, a
  // save as it was): no feature out of date.
  writeFileSync(
    id,
    linked(
      "Card",
      "./Card.stories.ts",
      '  Scenario: edited\n    Given the "Default" story\n',
    ),
  );
  expect(await fileChanged("change", id)).toEqual(nothing);
  expect(await fileChanged("change", storiesFile)).toEqual(nothing);
  // The stories file edited: its feature out of date; the feature's own event then: nothing.
  stories("echo/Card.stories.ts", ["A", "B"]);
  expect(await fileChanged("change", storiesFile)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  expect(await fileChanged("change", id)).toEqual(nothing);
});

test("two features on one stories file with the same label: refused, each naming the other once both are linked; one renamed or deleted, the other is the host's to make again", async () => {
  const one = file("src/Dup.feature", linked("Login", "./Dup.stories.ts"));
  const two = file(
    "src/Dup.feature.md",
    '# Feature: Login\n\n## Background:\n* Given the stories of "./Dup.stories.ts"\n\n## Scenario: s\n* Given the "Default" story\n',
  );
  stories("src/Dup.stories.ts", ["S"]);
  const { storybook, fileChanged } = project();
  /** `text` as a regular expression's, matching itself. */
  const literal = (text: string) =>
    text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const refused = (feature: string, other: string) =>
    new RegExp(
      `src/Dup\\.stories\\.ts already has a feature named "Feature: Login", rename one of them \\(story id "[^\\n]*\\n {4}${literal(other)}:\\d+:\\d+\\n {4}${literal(feature)}:\\d+:\\d+$`,
    );
  const planErrorOf = async (feature: string) => {
    const plan = await storybook.storybookPlanOf(feature);
    return "error" in plan ? textOf(plan.error) : undefined;
  };
  // The first linked: no other yet.
  expect(await planErrorOf(one)).toBeUndefined();
  expect(await planErrorOf(two)).toMatch(
    refused("src/Dup.feature.md", "src/Dup.feature"),
  );
  // Both linked: both refused.
  expect(await planErrorOf(one)).toMatch(
    refused("src/Dup.feature", "src/Dup.feature.md"),
  );
  // Its text edited, its label the same: no other to make again.
  file(
    "src/Dup.feature",
    linked(
      "Login",
      "./Dup.stories.ts",
      '  Scenario: t\n    Given the "Default" story\n',
    ),
  );
  expect(await fileChanged("change", one)).toEqual(nothing);
  // Renamed: the other to make again; neither refused.
  file("src/Dup.feature", linked("Login again", "./Dup.stories.ts"));
  expect(await fileChanged("change", one)).toEqual({
    ...nothing,
    staleFeatures: [two],
  });
  expect(await planErrorOf(one)).toBeUndefined();
  expect(await planErrorOf(two)).toBeUndefined();
  // The same label again, then the other deleted: the one left to make again, not refused.
  file(
    "src/Dup.feature",
    linked(
      "Login",
      "./Dup.stories.ts",
      '  Scenario: t\n    Given the "Default" story\n',
    ),
  );
  await fileChanged("change", one);
  expect(await planErrorOf(two)).toContain("already has");
  rmSync(two);
  expect(await fileChanged("unlink", two)).toMatchObject({
    staleFeatures: [one],
  });
  expect(await planErrorOf(one)).toBeUndefined();
});

test("a feature file Storybook doesn't list (no `stories` pattern matches it): its event links nothing, and a listed one with its label isn't refused", async () => {
  const listed = file(
    "listed/Cart.feature",
    linked("Cart", "./Cart.stories.ts"),
  );
  const node = file(
    "node/Cart.feature",
    linked("Cart", "../listed/Cart.stories.ts"),
  );
  stories("listed/Cart.stories.ts", ["S"]);
  const { storybook, fileChanged, counted } = project({ unlisted: [node] });
  expect("error" in (await storybook.storybookPlanOf(listed))).toBe(false);
  const changes = counted.linkedChanges;
  // Saved, added, deleted: never linked, nothing to make again.
  for (const type of ["change", "add", "unlink"] as const) {
    expect(await fileChanged(type, node)).toEqual(nothing);
  }
  expect(storybook.links.has(node)).toBe(false);
  expect(counted.linkedChanges).toBe(changes);
  expect("error" in (await storybook.storybookPlanOf(listed))).toBe(false);
});

test("a feature moved to another stories file, its label the same: the others on its old one to make again, no longer refused", async () => {
  const one = file("src/Move.feature", linked("Login", "./Move.stories.ts"));
  const two = file("src/Move2.feature", linked("Login", "./Move.stories.ts"));
  stories("src/Move.stories.ts", ["S"]);
  stories("src/Other.stories.ts", ["S"]);
  const { storybook, fileChanged } = project();
  const planErrorOf = async (feature: string) => {
    const plan = await storybook.storybookPlanOf(feature);
    return "error" in plan ? textOf(plan.error) : undefined;
  };
  await planErrorOf(one);
  expect(await planErrorOf(two)).toContain("already has a feature named");
  // The first names another stories file: the second, made again, isn't refused.
  file("src/Move.feature", linked("Login", "./Other.stories.ts"));
  expect(await fileChanged("change", one)).toEqual({
    ...nothing,
    staleFeatures: [two],
  });
  expect(await planErrorOf(two)).toBeUndefined();
  expect(await planErrorOf(one)).toBeUndefined();
});

test("a feature moved onto a stories file where another has its label: that one to make again, refused there; a comment in a stories file: nothing", async () => {
  const arriving = file(
    "arrive/Arriving.feature",
    linked("Cart", "./Here.stories.ts"),
  );
  const resident = file(
    "arrive/Resident.feature",
    linked("Cart", "./There.stories.ts"),
  );
  stories("arrive/Here.stories.ts", ["S"]);
  const there = stories("arrive/There.stories.ts", ["S"]);
  const { storybook, fileChanged } = project();
  const planErrorOf = async (feature: string) => {
    const plan = await storybook.storybookPlanOf(feature);
    return "error" in plan ? textOf(plan.error) : undefined;
  };
  expect(await planErrorOf(arriving)).toBeUndefined();
  expect(await planErrorOf(resident)).toBeUndefined();
  // Moved onto the resident's stories file: the resident, made again, is refused too.
  file("arrive/Arriving.feature", linked("Cart", "./There.stories.ts"));
  expect(await fileChanged("change", arriving)).toEqual({
    ...nothing,
    staleFeatures: [resident],
  });
  expect(await planErrorOf(resident)).toContain("already has a feature named");
  // A comment in the stories file, its stories the same: nothing.
  writeFileSync(there, `${readFileSync(there, "utf8")}// a comment\n`);
  expect(await fileChanged("change", there)).toEqual(nothing);
});

test("its tests' Vitest tags: their pickles' but Storybook's built-in ones (`@tag(dev)`, `@tag(!test)`), its stories' all of them", async () => {
  const id = file(
    "tags/Tagged.feature",
    linked(
      "Tagged",
      "./Tagged.stories.ts",
      '  @tag(!dev) @tag(slow) @tag(!test) @smoke\n  Scenario: s\n    Given the "Default" story\n',
    ),
  );
  stories("tags/Tagged.stories.ts", []);
  const { storybook } = project();
  const plan = await storybook.storybookPlanOf(id);
  if ("error" in plan) {
    throw plan.error;
  }
  expect(plan.tree.children).toMatchObject([{ tags: ["slow", "@smoke"] }]);
  expect(plan.stories.code).toContain(
    'tags: ["!dev","slow","!test","@smoke","!autodocs","!manifest"]',
  );
});

test("its tests' Vitest tags: their stories' as Storybook combines them, the preview's, the meta's and the story's own first; a preview's event with other tags, its features to make again", async () => {
  const id = file(
    "tags/Combined.feature",
    linked(
      "Combined",
      "./Combined.stories.ts",
      [
        "  Scenario: Plain",
        '    Given the "Primary" story',
        "  @tag(!smoke)",
        "  Scenario: Taken off",
        '    Given the "Default" story',
        "  @tag(!wip) @tag(wip)",
        "  Scenario: Put back",
        '    Given the "Primary" story',
        "",
      ].join("\n"),
    ),
  );
  file(
    "tags/Combined.stories.ts",
    'export default { title: "T", tags: ["visual", "smoke"] };\nexport const Default = {};\nexport const Primary = { tags: ["wip"] };\n',
  );
  // The preview, as a list of tags (the host reads it with Storybook's `readConfig`).
  const preview = file("tags/preview.json", '["fast", "!dev"]');
  const previewTags: PreviewTags = {
    isPreview: (changed) => changed === preview,
    read: () =>
      Promise.resolve(JSON.parse(readFileSync(preview, "utf8")) as string[]),
  };
  const { storybook, fileChanged } = project({ previewTags });
  const testTags = async () => {
    const plan = await storybook.storybookPlanOf(id);
    if ("error" in plan) {
      throw plan.error;
    }
    return plan.tree.children.map((test) => ("tags" in test ? test.tags : []));
  };
  expect(await testTags()).toEqual([
    ["fast", "visual", "smoke", "wip"],
    ["fast", "visual"],
    ["fast", "visual", "smoke", "wip"],
  ]);
  // Another file's event: nothing; the preview's, its tags the same: nothing; others: the feature.
  expect(await fileChanged("change", storybookSteps)).toEqual(nothing);
  expect(await fileChanged("change", preview)).toEqual(nothing);
  writeFileSync(preview, '["!fast", "visual"]');
  expect(await fileChanged("change", preview)).toEqual({
    ...nothing,
    staleFeatures: [id],
  });
  expect(await testTags()).toEqual([
    ["visual", "smoke", "wip"],
    ["visual"],
    ["visual", "smoke", "wip"],
  ]);
});

test("a feature fixed before the plugin's watcher tells it (Storybook's indexer asking first): planned, not its old error", async () => {
  stories("src/Fixed.stories.ts", ["S"]);
  const id = file("src/Fixed.feature", linked("Fixed", "./Fixed.stories.ts"));
  const { storybook, fileChanged } = project();
  expect(await storybook.storybookPlanOf(id)).not.toHaveProperty("error");
  // Broken, and its event told: its label can't be read.
  file("src/Fixed.feature", "@tag\nNot Gherkin\n");
  await fileChanged("change", id);
  expect(await storybook.storybookPlanOf(id)).toHaveProperty("error");
  // Fixed, and Storybook's indexer asks before the plugin's watcher tells it.
  file("src/Fixed.feature", linked("Fixed", "./Fixed.stories.ts"));
  expect(await storybook.storybookIndexPlanOf(id)).not.toHaveProperty("error");
});

test("the Storybook steps' scan errors: every Storybook feature stopped by them, under its links' error, each at its place", async () => {
  const ids = [
    file("scan/Form.feature", linked("Form", "./Form.stories.ts")),
    file("scan/Menu.feature", linked("Menu", "./Menu.stories.ts")),
  ];
  stories("scan/Form.stories.ts", ["A"]);
  stories("scan/Menu.stories.ts", ["A"]);
  const unparsable = file(
    "support/unparsable.ts",
    `Given("a step", () => {});\n/* never closed\n`,
  );
  const refused = file(
    "support/refused.ts",
    `import { When as Step } from "@cucumber/cucumber";\nStep("the {storybook:story} story (", () => {});\n`,
  );
  try {
    const { storybook } = project();
    for (const id of ids) {
      const plan = await storybook.storybookPlanOf(id);
      expect("error" in plan && textOf(plan.error)).toBe(
        [
          "[@lotun/storybook-cucumber] feature file can't be linked to stories",
          "  - When can't be defined",
          "    support/refused.ts:2:1",
          "    Caused by: Error: This Cucumber Expression has a problem at column 29:",
          "    ",
          "    the {storybook:story} story (",
          "                                ^",
          "    The '(' does not have a matching ')'.",
          "    If you did not intend to use optional text you can use '\\(' to escape the optional text",
          "  - the support file can't be parsed (Unterminated multiline comment)",
          "    support/unparsable.ts:2:1",
        ].join("\n"),
      );
    }
  } finally {
    rmSync(unparsable);
    rmSync(refused);
  }
});

test("the Storybook steps only moved (a line above them): the features whose plan failed are the host's to make again, their errors at the new places; the others not", async () => {
  const failing = file(
    "moved/Card.feature",
    linked(
      "Card",
      "./Card.stories.ts",
      '  Scenario: s\n    Given the "Default" card\n',
    ),
  );
  const passing = file(
    "moved/Menu.feature",
    linked("Menu", "./Menu.stories.ts"),
  );
  stories("moved/Card.stories.ts", []);
  stories("moved/Menu.stories.ts", []);
  // Two Storybook steps a step's text matches: the feature's error lists both.
  const twice = [
    `Given("the {storybook:story} card", () => {});`,
    `Given("the {storybook:storyUnmounted} card", () => {});`,
  ].join("\n");
  const cards = file("support/cards.ts", `${twice}\n`);
  try {
    const { storybook, fileChanged } = project();
    const errorOf = async (id: string) => {
      const plan = await storybook.storybookPlanOf(id);
      return "error" in plan ? textOf(plan.error) : undefined;
    };
    expect(await errorOf(failing)).toContain(
      "matches 2 Storybook steps, word them so it matches one\n    support/cards.ts:1:1\n    support/cards.ts:2:1\n    moved/Card.feature:5:5",
    );
    expect(await errorOf(passing)).toBeUndefined();
    file("support/cards.ts", `// The cards' steps.\n${twice}\n`);
    expect(await fileChanged("change", cards)).toEqual({
      ...nothing,
      staleFeatures: [failing],
    });
    expect(await errorOf(failing)).toContain(
      "\n    support/cards.ts:2:1\n    support/cards.ts:3:1\n",
    );
    // Saved as it is: nothing.
    expect(await fileChanged("change", cards)).toEqual(nothing);
    // Fixed (one step left, in its place): its expressions others, every Storybook feature.
    file(
      "support/cards.ts",
      `// The cards' steps.\n${twice.split("\n")[0] ?? ""}\n`,
    );
    expect((await fileChanged("change", cards)).staleFeatures).toEqual(
      expect.arrayContaining([failing, passing]),
    );
    expect(await errorOf(failing)).toBeUndefined();
  } finally {
    rmSync(cards);
  }
});

test("Storybook's automatic title failing to be read: the feature's plan fails, made again at the next event of any file, its title then", async () => {
  const id = file(
    "titles/Plain.feature",
    linked("Plain", "./Plain.stories.ts"),
  );
  // No title written: Storybook's automatic one.
  file(
    "titles/Plain.stories.ts",
    "export default {};\nexport const Default = {};\nexport const A = {};\n",
  );
  let asked = 0;
  const plans = createFeaturePlans({
    root: () => root,
    options: { import: ["support"] },
  });
  const storybook = createStorybookPlans({
    plans,
    root: () => root,
    titleOf: () => {
      asked += 1;
      return asked === 1
        ? Promise.reject(new Error("main.ts's stories failed"))
        : Promise.resolve("Plain");
    },
    indexers: csfIndexers,
  });
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    error: {
      message: "[@lotun/storybook-cucumber] feature file can't be planned",
      cause: { message: "main.ts's stories failed" },
    },
  });
  // Any other file's event: the feature to make again, its title read then.
  expect(
    await storybook.onFileChange(
      "change",
      path.join(root, "titles/Plain.tsx"),
      false,
    ),
  ).toEqual([id]);
  expect(await storybook.storybookPlanOf(id)).toMatchObject({
    stories: { title: "Plain/Feature: Plain" },
  });
  // Read since: another event, nothing.
  expect(
    await storybook.onFileChange(
      "change",
      path.join(root, "titles/Plain.tsx"),
      false,
    ),
  ).toEqual([]);
});
