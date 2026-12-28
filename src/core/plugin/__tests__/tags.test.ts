// The tags declared on a project (`../tags.ts`): its own definition, another project's, none.
import { expect, test } from "vitest";
import type { TestTagDefinition } from "vitest/config";
import type { TestProject } from "vitest/node";
import { declareTagNames, tagDefinitions } from "../tags.ts";

/** A Vitest's projects, each with its `tags` (the root config's first): what the plugin reads of them. */
const projectsWith = (
  root: TestTagDefinition[],
  ...tags: (TestTagDefinition[] | undefined)[]
) => {
  const vitest = { config: { tags: root }, projects: [] as TestProject[] };
  vitest.projects = tags.map(
    (own) => ({ vitest, config: { tags: own } }) as unknown as TestProject,
  );
  return vitest.projects;
};

test("each definition by its name: the first config's that has one", () => {
  const own = { name: "@a", retry: 1 };
  const other = { name: "@b", timeout: 5 };
  expect([
    ...tagDefinitions([
      { tags: [own] },
      {},
      { tags: [{ name: "@a", retry: 2 }, other] },
    ]).values(),
  ]).toEqual([own, other]);
});

test("a tag is declared as its project defines it, else the root's config, else the first project, else with nothing", () => {
  const [project] = projectsWith(
    [
      { name: "@own", retry: 2 },
      { name: "@root", retry: 2 },
    ],
    [{ name: "@own", retry: 1 }],
    [
      { name: "@root", retry: 3 },
      { name: "@other", retry: 3 },
    ],
    [{ name: "@other", retry: 4 }],
  );
  const names = ["@own", "@root", "@other", "@none", "@none"];
  // Again, as at each run's start: nothing twice.
  for (const each of [names, names]) {
    declareTagNames(project as TestProject, each);
    expect(project?.config.tags).toEqual([
      { name: "@own", retry: 1 },
      { name: "@root", retry: 2 },
      { name: "@other", retry: 3 },
      { name: "@none", description: "Gherkin tag" },
    ]);
  }
});

test("a project without tags of its own", () => {
  const [project] = projectsWith([], undefined);
  declareTagNames(project as TestProject, ["@smoke"]);
  expect(project?.config.tags).toEqual([
    { name: "@smoke", description: "Gherkin tag" },
  ]);
});
