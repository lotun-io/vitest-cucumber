// Native cucumber's messages and the runtime's, compared message by message (a copy of the root
// compatibility kit's, `compatibility/utils/kit.ts`, without its page's rules): each stream's ids
// numbered, times, frames and each implementation's own values left out, cucumber's test cases where
// the runtime sends them (just before each runs), both's in their feature files' order.

/** Keys left out of a message (cucumber-js's compatibility check leaves them out too). */
const ignoredKeys = new Set([
  "timestamp",
  "duration",
  "workerId",
  // An error's text and stack: its frames are each runtime's own (its type and message stay).
  "stackTrace",
]);

/**
 * A snippet's code with its function an arrow function: the runtime writes a step's snippet that
 * way (`../src/runner/suggestion.ts`), cucumber as a `function`. The rest of it is compared
 * as it is: its expression, its parameters, its body.
 */
const asArrowSnippet = (code: string) =>
  code.replace(/', function \(([^)]*)\) \{\n/, "', ($1) => {\n");

/**
 * Whether `key` holds an id or ids (`id`, `pickleId`, `astNodeIds`, …): each implementation's own
 * values, compared as numbers (see `withIdsNumbered`). Not `workerId`, each runtime's own.
 */
const isId = (key: string) => key !== "workerId" && /^id$|Ids?$/.test(key);

/**
 * A stream with each id as the number of its first appearance (`#1`, `#2`, …), where it's given
 * and wherever a message refers to it: two streams whose messages are linked alike read alike,
 * whatever ids each implementation gives. A message's keys are read in their sorted order (each
 * implementation writes them in its own).
 */
const withIdsNumbered = (envelopes: readonly object[]) => {
  const numbers = new Map<string, string>();
  const numberOf = (id: string) => {
    const known = numbers.get(id);
    if (known) {
      return known;
    }
    const number = `#${String(numbers.size + 1)}`;
    numbers.set(id, number);
    return number;
  };
  const numbered = (value: unknown, key = ""): unknown => {
    if (Array.isArray(value)) {
      return value.map((item) => numbered(item, key));
    }
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, item]) => [name, numbered(item, name)]),
      );
    }
    return typeof value === "string" && isId(key) ? numberOf(value) : value;
  };
  return envelopes.map((envelope) => numbered(envelope));
};

/** A message's value, as compared: times and frames left out (see `ignoredKeys`). */
const normalized = (value: unknown, key = ""): unknown => {
  if (typeof value === "string") {
    return value.replaceAll("\\", "/");
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalized(item, ""));
  }
  if (value !== null && typeof value === "object") {
    // Keys sorted: the same message, whatever order each implementation writes its keys in.
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([name, item]) => {
          if (ignoredKeys.has(name)) {
            return [];
          }
          // A result's message is its error, formatted with its stack (a step's, a BeforeAll's
          // or an AfterAll's).
          if (
            (key === "testStepResult" || key === "result") &&
            name === "message"
          ) {
            return [];
          }
          // An undefined step's snippet: cucumber's `function` as the runtime's arrow function.
          if (name === "code" && typeof item === "string") {
            return [[name, normalized(asArrowSnippet(item), name)]];
          }
          // A definition's file: its name (a page loads the steps' page copy, `steps-page/`).
          if (key === "sourceReference" && name === "uri") {
            return [[name, String(item).split(/[\\/]/).at(-1)]];
          }
          return [[name, normalized(item, name)]];
        }),
    );
  }
  return value;
};

/**
 * A stream's messages as compared: `meta` left out (each implementation's own), its ids numbered
 * (see `withIdsNumbered`), each normalized.
 */
const comparable = (envelopes: readonly object[]) =>
  withIdsNumbered(envelopes.filter((envelope) => !("meta" in envelope))).map(
    (envelope) => JSON.stringify(normalized(envelope, "")),
  );

/**
 * Cucumber's stream with each test case where the runtime's has it: just before its first
 * `testCaseStarted` (cucumber sends every test case before any runs; the runtime, a scenario's as it
 * runs). A test case that never starts stays where it is.
 */
const testCasesAsStreamed = (envelopes: readonly object[]) => {
  const testCases = new Map<string, object>();
  for (const envelope of envelopes) {
    if ("testCase" in envelope) {
      testCases.set((envelope.testCase as { id: string }).id, envelope);
    }
  }
  const started = new Set(
    envelopes.flatMap((envelope) =>
      "testCaseStarted" in envelope
        ? [(envelope.testCaseStarted as { testCaseId: string }).testCaseId]
        : [],
    ),
  );
  return envelopes.flatMap((envelope) => {
    if ("testCase" in envelope) {
      return started.has((envelope.testCase as { id: string }).id)
        ? []
        : [envelope];
    }
    if ("testCaseStarted" in envelope) {
      const { testCaseId } = envelope.testCaseStarted as { testCaseId: string };
      const testCase = testCases.get(testCaseId);
      testCases.delete(testCaseId);
      return testCase ? [testCase, envelope] : [envelope];
    }
    return [envelope];
  });
};

/**
 * A stream with its test cases (each from its `testCase` to the next, attempts and all) in their
 * feature files' order, each file's in the order they ran: which file runs first is each host's
 * own (cucumber's, Vitest's).
 */
const testCasesByFeature = (envelopes: readonly object[]) => {
  const uris = new Map(
    envelopes.flatMap((envelope) =>
      "pickle" in envelope
        ? [
            [
              (envelope.pickle as { id: string }).id,
              (envelope.pickle as { uri: string }).uri,
            ] as const,
          ]
        : [],
    ),
  );
  const head: object[] = [];
  const testCases: { uri: string; envelopes: object[] }[] = [];
  const tail: object[] = [];
  for (const envelope of envelopes) {
    if (tail.length > 0 || (testCases.length > 0 && !inTestCase(envelope))) {
      tail.push(envelope);
    } else if ("testCase" in envelope) {
      const { pickleId } = envelope.testCase as { pickleId: string };
      testCases.push({ uri: uris.get(pickleId) ?? "", envelopes: [envelope] });
    } else if (testCases.length > 0) {
      testCases.at(-1)?.envelopes.push(envelope);
    } else {
      head.push(envelope);
    }
  }
  return [
    ...head,
    ...testCases
      .sort((a, b) => a.uri.localeCompare(b.uri))
      .flatMap(({ envelopes: own }) => own),
    ...tail,
  ];
};

/** Whether `envelope` is a test case's (not the run's AfterAll's, nor its end). */
const inTestCase = (envelope: object) =>
  !(
    "testRunHookStarted" in envelope ||
    "testRunHookFinished" in envelope ||
    "testRunFinished" in envelope
  );

/**
 * The differences between native cucumber's messages and the runtime's, message by message, after
 * numbering each's ids (see `withIdsNumbered`) and normalizing both (see `normalized`), cucumber's test cases where the runtime sends them (see
 * `testCasesAsStreamed`), both's in their feature files' order (see `testCasesByFeature`): none if
 * the runtime's stream is cucumber's.
 */
export const compareMessages = (
  native: readonly object[],
  runtime: readonly object[],
) => {
  const expected = comparable(testCasesByFeature(testCasesAsStreamed(native)));
  const actual = comparable(testCasesByFeature(runtime));
  const differences: string[] = [];
  for (let at = 0; at < Math.max(expected.length, actual.length); at++) {
    if (expected[at] !== actual[at]) {
      differences.push(
        `message #${String(at + 1)}:\n  native ${expected[at] ?? "(none)"}\n  runtime ${actual[at] ?? "(none)"}`,
      );
    }
  }
  return differences;
};
