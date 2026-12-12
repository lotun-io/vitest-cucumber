// A sample run by the runtime, as cucumber runs it (with its `--retry`):
// its feature files parsed as cucumber parses them, its support code loaded through the kit's
// `@cucumber/fake-cucumber` stand-in (`./fakeCucumber.ts`) and built, then the BeforeAll hooks,
// every scenario (each attempt, a retry its previous attempt's test case) and the AfterAll hooks.
// Its stream is cucumber's messages, in the runtime's own order (`./compare.ts` allows for where it
// isn't cucumber's): each feature file's source, document and pickles, the support code's messages,
// `testRunStarted`, each run's messages as it ends, `testRunFinished`. Its samples get what
// cucumber gives them, made as a project's `defineSupport` makes it (the runtime makes no World):
// a `context` call's run context, cucumber's `{ parameters }`, and a `world` call's World,
// cucumber's own `World` (its parameters a clone of the context's, as cucumber's), its `attach`,
// `log` and `link` cucumber's attachment manager (`./attachmentManager.ts`) on the runtime's
// `attach`; the `DataTable` their `@cucumber/fake-cucumber` gives (`./fakeCucumber.ts`: the
// runtime's, so a sample's `new DataTable(…)` is a step's, whatever its convention); their
// snippets cucumber's.
import { World } from "@cucumber/cucumber";
import { generateMessages, makeSourceEnvelope } from "@cucumber/gherkin";
import {
  IdGenerator,
  TimeConversion,
  type Envelope,
  type GherkinDocument,
  type Pickle,
} from "@cucumber/messages";
import { createRuntime, type Runtime } from "../src/runner/runner.ts";
import type { Convention } from "../src/types/supportCode.ts";
import { managerOf } from "./attachmentManager.ts";
import { recordSupport } from "./fakeCucumber.ts";
import { filesOf, retryOf } from "./samples.ts";

/** A sample's feature files, parsed as cucumber does (`features/<name>`, its run's `uri`s). */
const featuresOf = (sample: string, newId: IdGenerator.NewId) =>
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
  convention: Convention = "@cucumber/cucumber",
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
  const runtime: Runtime = createRuntime({
    calls: [
      // What a project's `defineSupport` records: cucumber's context, and its World (called only
      // as a scenario starts: `runtime` made by then).
      {
        method: "context",
        args: [({ parameters }: { parameters: unknown }) => ({ parameters })],
      },
      {
        method: "world",
        args: [
          ({ parameters }: { parameters: unknown }) =>
            new World({
              parameters: structuredClone(parameters),
              ...managerOf(runtime.attach),
            }),
        ],
      },
      ...calls,
    ],
    newId,
    options: { strict: true },
    environment: { snippets: "@cucumber/cucumber" },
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
      let run = await runtime.runScenario(document, pickle, {
        attempt,
        moreAttemptsRemaining: retry > 0,
      });
      messages.push(...run.query.envelopes());
      while (run.willBeRetried) {
        attempt++;
        run = await runtime.runScenario(document, pickle, {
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
