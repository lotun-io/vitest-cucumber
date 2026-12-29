// A sample run by the runtime, as cucumber runs it (with its `--retry`): its feature files parsed
// as cucumber parses them, its support code loaded through the kit's `@cucumber/fake-cucumber`
// stand-in (`./fakeCucumber.ts`) and built, then the BeforeAll hooks, every scenario (each attempt,
// a retry its previous attempt's test case) and the AfterAll hooks. Its stream is cucumber's
// messages, in the runtime's own order (`./compare.ts` allows for where it isn't cucumber's): each
// feature file's source, document and pickles, the support code's messages, `testRunStarted`, each
// run's messages as it ends, `testRunFinished`. Its runtime has both presets' conventions, and its
// run starts with cucumber's preset's settings, in either convention, so its samples get what
// cucumber gives them, the runtime's alone: the run's context `{ parameters }`, cucumber's World
// (the runtime's port: its parameters a clone, its `attach`, `log` and `link` cucumber's attachment
// manager), its snippets, its 5000 ms default timeout; the `DataTable` their
// `@cucumber/fake-cucumber` gives (`./fakeCucumber.ts`: the runtime's, so a sample's `new
// DataTable(…)` is a step's, whatever its convention).
import { generateMessages, makeSourceEnvelope } from "@cucumber/gherkin";
import {
  TimeConversion,
  type Envelope,
  type GherkinDocument,
  type Pickle,
} from "@cucumber/messages";
import { createPreset } from "../src/presets/presets.ts";
import { createRuntime } from "../src/runner/runner.ts";
import type { PresetName } from "../src/types/convention.ts";
import { IdGenerator } from "../src/utils/idGenerator.ts";
import { recordSupport } from "./fakeCucumber.ts";
import { filesOf, retryOf } from "./samples.ts";

/** A sample's feature files, parsed as cucumber does (`features/<name>`, its run's `uri`s). */
const featuresOf = (sample: string, newId: () => string) =>
  filesOf(sample)
    .features.sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, content }) => {
      const uri = `features/${name}`;
      const source = makeSourceEnvelope(content, uri);
      const envelopes = source.source
        ? generateMessages(content, uri, source.source.mediaType, {
            includeSource: true,
            includeGherkinDocument: true,
            includePickles: true,
            newId,
          })
        : [];
      return envelopes;
    });

/**
 * Runs `sample` with the runtime, its support code in `convention` (`./fakeCucumber.ts`): its success
 * and its messages.
 */
export const runSample = async (
  sample: string,
  convention: PresetName = "@cucumber/cucumber",
) => {
  const newId = IdGenerator.uuid();
  const { support: supportFiles } = filesOf(sample);
  const retry = retryOf(sample);

  const features = featuresOf(sample, newId);
  const documents = new Map<string, GherkinDocument>();
  const pickles: Pickle[] = [];
  for (const envelope of features.flat()) {
    if (envelope.gherkinDocument?.uri) {
      documents.set(envelope.gherkinDocument.uri, envelope.gherkinDocument);
    }
    if (envelope.pickle) {
      pickles.push(envelope.pickle);
    }
  }

  const calls = await recordSupport(async () => {
    for (const file of supportFiles) {
      // A module of its own per convention: one already imported records nothing again.
      await import(
        /* @vite-ignore */ `${file}?convention=${convention.slice(1)}`
      );
    }
  }, convention);
  const cucumber = createPreset("@cucumber/cucumber");
  const runtime = createRuntime({
    calls,
    newId,
    options: { strict: true },
    conventions: {
      "@cucumber/cucumber": cucumber.convention,
      "@lotun/vitest-cucumber": createPreset("@lotun/vitest-cucumber")
        .convention,
    },
    settings: cucumber.settings,
  });

  const messages: Envelope[] = [
    ...features.flat(),
    ...runtime.supportMessages(),
    {
      testRunStarted: {
        id: "",
        timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(Date.now()),
      },
    },
  ];
  let success = true;

  const beforeAll = await runtime.beforeAll();
  messages.push(...beforeAll.query.envelopes());
  success &&= beforeAll.success;

  if (beforeAll.success) {
    for (const pickle of pickles) {
      const document = documents.get(pickle.uri);
      if (!document) {
        throw new Error(`no document for ${pickle.uri}`);
      }
      let attempt = 0;
      let run = await runtime.runScenario({
        gherkinDocument: document,
        pickle,
        attempt,
        moreAttemptsRemaining: retry > 0,
      });
      messages.push(...run.query.envelopes());
      while (run.willBeRetried) {
        attempt++;
        run = await runtime.runScenario({
          gherkinDocument: document,
          pickle,
          attempt,
          moreAttemptsRemaining: attempt < retry,
          testCase: run.testCase,
        });
        messages.push(...run.query.envelopes());
      }
      success &&= run.success;
    }
  }

  const afterAll = await runtime.afterAll();
  messages.push(...afterAll.query.envelopes());
  success &&= afterAll.success;

  messages.push({
    testRunFinished: {
      testRunStartedId: "",
      success,
      timestamp: TimeConversion.millisecondsSinceEpochToTimestamp(Date.now()),
    },
  });
  return { success, messages };
};
