// Whether a generated scenario's case gets the default links in a Storybook mode (`defaultLinksFor`:
// a case written for node or browser mode too, its features naming no stories, run on the empty
// stories' meta by the repository's links transform, `./harness.ts`), read from its definition at
// run time: nothing is written into any feature file for it. The scenario's case is found by its
// file (`e2e/features/<mode>/<topic>.feature`, or `<mode>/config/<config>.feature` with scenarios
// named `<topic>: <case>`: `../../utils/generate.ts`) and its scenario's name as written (an
// Outline's, not its rows'), in its topic's folder alone (the only one read).
import type { GherkinDocument, Pickle } from "@cucumber/messages";
import path from "node:path";
import type { Mode } from "../../types/cases.ts";
import {
  defaultLinksFor,
  isStorybookProject,
  modes,
} from "../../utils/cases.ts";
import { loadTopic } from "../../utils/topics.ts";

const repository = path.resolve(import.meta.dirname, "../../..");
const features = path.join(repository, "e2e/features");

/** The topics read so far, by name: each once per worker. */
const topics = new Map<string, ReturnType<typeof loadTopic>>();

/** The name of `pickle`'s scenario in `document`, as written (an Outline's with its `<…>`). */
const scenarioNameOf = (document: GherkinDocument, pickle: Pickle) => {
  const [id] = pickle.astNodeIds;
  const scenario = document.feature?.children.find(
    (child) => child.scenario?.id === id,
  )?.scenario;
  if (!scenario) {
    throw new Error(`no scenario of ${pickle.uri} for "${pickle.name}"`);
  }
  return scenario.name;
};

/** Whether `pickle`'s case (of `document`) gets the default links: in a Storybook mode only. */
export const defaultLinksOf = async (
  document: GherkinDocument,
  pickle: Pickle,
) => {
  const [mode = "", ...rest] = path
    .relative(features, path.resolve(repository, pickle.uri))
    .split(path.sep);
  if (!modes.includes(mode as Mode) || !isStorybookProject(mode as Mode)) {
    return false;
  }
  const name = scenarioNameOf(document, pickle);
  const [topicName, caseName] =
    rest[0] === "config"
      ? [name.slice(0, name.indexOf(": ")), name.slice(name.indexOf(": ") + 2)]
      : [path.basename(rest[0] ?? "", ".feature"), name];
  const read =
    topics.get(topicName) ??
    loadTopic(topicName).catch((error: unknown) => {
      throw new Error(
        `no topic e2e/cases/${topicName}/ for ${pickle.uri} ("${name}")`,
        { cause: error },
      );
    });
  topics.set(topicName, read);
  const topic = await read;
  const testCase = topic.cases.find(({ name: each }) => each === caseName);
  if (!testCase) {
    throw new Error(
      `no case "${caseName}" of e2e/cases/${topicName}/ for ${pickle.uri}`,
    );
  }
  return defaultLinksFor(testCase.modes ?? topic.modes);
};
