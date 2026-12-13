// A run's query: the run's own messages, read once as the runner writes them (`update`: a
// BeforeAll or AfterAll hooks' run, `./runner.ts`; a scenario's, `./testCaseRunner.ts`), then
// looked up (`../types/query.ts`): its results, a step's text and Gherkin location, its
// attachments, and what the summary reads. Each result's real errors (what the user's code threw,
// rejected with or passed its callback, or cucumber's own: a timeout, a wrong arity) come with its
// message and are kept on the query's record of it (`Finished["failures"]`; the run's crash,
// `testRunFailures`), never on the message: the messages stay cucumber's. The support code's
// lookups are the support query's (`./supportQuery.ts`), read once for every run; the scenario's
// Gherkin document, its pickle and a retry's test case are its `context`, read for its lookups,
// never kept. Named after `@cucumber/query`, but only what the plugin needs. Anywhere.
import type {
  Attachment,
  Envelope,
  FeatureChild,
  GherkinDocument,
  Location,
  PickleStep,
  RuleChild,
  SourceReference,
  Step,
  Suggestion,
  TestRunFinished,
  TestStep,
} from "@cucumber/messages";
import type { Finished, Query, SupportQuery } from "../types/query.ts";
import { isUnexplained } from "./statuses.ts";

/** A run's query, as the runtime writes it: `update` is the runtime's alone (`Query` has none). */
export interface RunQuery extends Query {
  /**
   * Reads one more of the run's messages, and keeps it; `failures`, the real errors behind its
   * result (a test step's, a test run hook's, `testRunFinished`'s).
   */
  update(envelope: Envelope, failures?: readonly unknown[]): void;
}

/**
 * A run's query, on `support` (its definitions, hooks and parameter types looked up there), its
 * `context` read for its lookups (a scenario's Gherkin document and pickle, a retry's test case).
 */
export const createRunQuery = ({
  support,
  context = [],
}: {
  support: SupportQuery;
  context?: readonly Envelope[];
}): RunQuery => {
  /** The run's own messages, in order. */
  const all: Envelope[] = [];
  /** Its finished test steps and test run hooks, in order. */
  const results: Finished[] = [];
  const attachments: Attachment[] = [];
  /** Each test step, with its test case's steps (a hook's place is around the first step). */
  const testSteps = new Map<
    string,
    { testStep: TestStep; testSteps: readonly TestStep[]; index: number }
  >();
  const pickleSteps = new Map<string, PickleStep>();
  /** The Gherkin steps, by id: a scenario's, a background's or a rule's. */
  const steps = new Map<string, Step>();
  const suggestions: Suggestion[] = [];
  let firstUnexplained: Finished | undefined;
  let testRunFinished: TestRunFinished | undefined;
  let testRunFailures: readonly unknown[] = [];

  const finish = (finished: Finished) => {
    results.push(finished);
    if (!firstUnexplained && isUnexplained(finished.result.status)) {
      firstUnexplained = finished;
    }
  };

  const updateSteps = ({ feature }: GherkinDocument) => {
    const add = ({ background, scenario }: FeatureChild | RuleChild) => {
      for (const step of [
        ...(background?.steps ?? []),
        ...(scenario?.steps ?? []),
      ]) {
        steps.set(step.id, step);
      }
    };
    for (const child of feature?.children ?? []) {
      add(child);
      for (const ruleChild of child.rule?.children ?? []) {
        add(ruleChild);
      }
    }
  };

  /** Reads a message for the lookups, with its result's failures (none: a context's). */
  const read = (envelope: Envelope, failures: readonly unknown[] = []) => {
    if (envelope.testStepFinished) {
      const { testStepId, testStepResult } = envelope.testStepFinished;
      finish({ result: testStepResult, testStepId, failures });
    } else if (envelope.testRunHookFinished) {
      finish({ result: envelope.testRunHookFinished.result, failures });
    } else if (envelope.attachment) {
      attachments.push(envelope.attachment);
    } else if (envelope.testCase) {
      const { testSteps: each } = envelope.testCase;
      each.forEach((testStep, index) => {
        testSteps.set(testStep.id, { testStep, testSteps: each, index });
      });
    } else if (envelope.pickle) {
      for (const step of envelope.pickle.steps) {
        pickleSteps.set(step.id, step);
      }
    } else if (envelope.gherkinDocument) {
      updateSteps(envelope.gherkinDocument);
    } else if (envelope.suggestion) {
      suggestions.push(envelope.suggestion);
    } else if (envelope.testRunFinished) {
      testRunFinished = envelope.testRunFinished;
      testRunFailures = failures;
    }
  };

  /** The Gherkin step a pickle step comes from. */
  const stepOf = ({ astNodeIds }: PickleStep) => steps.get(astNodeIds[0] ?? "");

  /** The pickle step test step `testStepId` runs, if it's a step (not a hook). */
  const pickleStepOf = (testStepId: string | undefined) => {
    const pickleStepId =
      testStepId === undefined
        ? undefined
        : testSteps.get(testStepId)?.testStep.pickleStepId;
    return pickleStepId === undefined
      ? undefined
      : pickleSteps.get(pickleStepId);
  };

  /**
   * A test step's text as the feature file reads (keyword included, an outline's with the example's
   * values) and its Gherkin location; a hook's, its kind and name as cucumber's formatters title it
   * (`Before`, `After (close the shop)`) and its definition's `sourceReference`.
   */
  const testStepOf = (
    testStepId: string | undefined,
  ): {
    text: string;
    location?: Location;
    sourceReference?: SourceReference;
  } => {
    const pickleStep = pickleStepOf(testStepId);
    if (pickleStep) {
      const step = stepOf(pickleStep);
      return {
        text: `${step?.keyword ?? ""}${pickleStep.text}`,
        location: step?.location,
      };
    }
    // The hook's type (`BEFORE_TEST_CASE`, `AFTER_TEST_CASE`), else its place around the first step
    // (a scenario without steps has none: its hooks are its Before hooks then).
    const entry =
      testStepId === undefined ? undefined : testSteps.get(testStepId);
    const hookId = entry?.testStep.hookId;
    const hook = hookId === undefined ? undefined : support.hook(hookId);
    const type = hook?.type;
    const before = type
      ? type.startsWith("BEFORE")
      : !entry ||
        !entry.testSteps.some(
          ({ pickleStepId }, index) =>
            pickleStepId !== undefined && index < entry.index,
        );
    const kind = before ? "Before" : "After";
    return {
      text: hook?.name ? `${kind} (${hook.name})` : kind,
      ...(hook && { sourceReference: hook.sourceReference }),
    };
  };

  /** The texts of the undefined steps (an outline's with its example's values). */
  const undefinedStepTexts = () =>
    results.flatMap(({ result, testStepId }) => {
      const text =
        result.status === "UNDEFINED"
          ? pickleStepOf(testStepId)?.text
          : undefined;
      return text === undefined ? [] : [text];
    });

  for (const envelope of context) {
    read(envelope);
  }
  return {
    envelopes: (): readonly Envelope[] => all,
    results: (): readonly Finished[] => results,
    testStepResults: (): readonly Finished[] =>
      results.filter(({ testStepId }) => testStepId !== undefined),
    attachments: (): readonly Attachment[] => attachments,
    parameterTypes: support.parameterTypes,
    undefinedParameterTypes: support.undefinedParameterTypes,
    suggestions: (): readonly Suggestion[] => suggestions,
    testStep: (testStepId: string) => testSteps.get(testStepId)?.testStep,
    stepOf,
    stepDefinition: support.stepDefinition,
    hook: support.hook,
    firstUnexplained: () => firstUnexplained,
    testRunFinished: () => testRunFinished,
    testRunFailures: () => testRunFailures,
    update: (envelope, failures) => {
      all.push(envelope);
      read(envelope, failures);
    },
    pickleStepOf,
    testStepOf,
    undefinedStepTexts,
  };
};
