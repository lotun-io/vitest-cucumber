// Cucumber's validation of a definition's arguments (13.3.0's
// `lib/support_code_library_builder/validate_arguments.ts`): its checks, in its order, for each kind
// of definition; the messages are the runtime's (what's wrong, then what to do), each thrown as the
// user's error (`RuntimeError`: `../runner/support/callErrors.ts` gives it the call's frames). Its options
// check refuses `null` too: cucumber's `typeof options === "object"` lets it by and its next check
// reads `options.timeout`, a bare TypeError (`Given("x", null, fn)`, `Before(null, fn)`);
// cucumber's types take an object or a function. One check is the runtime's own: a BeforeAll or
// AfterAll hook's `on` is `"WORKER"` or `"COORDINATOR"`, cucumber's targets (cucumber reads any
// other value as neither). Whether a run takes a `"COORDINATOR"` one is the run's setting
// (`Settings["coordinator"]`, `../runner/support/supportCalls.ts`). Anywhere.
import { RuntimeError } from "../utils/errors.ts";

type Args = {
  code?: unknown;
  pattern?: unknown;
  options?: Record<string, unknown>;
};

interface Validation {
  predicate(args: Args): boolean;
  /** What's wrong with a call to `method` (`Given`, `Before`, …) with `args`. */
  message(method: string, args: Args): string;
}

/** The options argument (`argument`: which one); `tags`: a string of tags may be given instead. */
const optionsValidation = (argument: string, tags = false): Validation => ({
  predicate: ({ options }) => typeof options === "object" && options !== null,
  message: (method) =>
    `${method}'s ${argument} argument should be its options (an object)${tags ? ", its tags (a string)" : ""} or its code (a function)`,
});

const optionsTimeoutValidation: Validation = {
  predicate: ({ options }) =>
    options?.timeout == null || typeof options.timeout === "number",
  message: (method) =>
    `${method}'s timeout option should be a number of milliseconds`,
};

const fnValidation = (argument: string): Validation => ({
  predicate: ({ code }) => typeof code === "function",
  message: (method) =>
    `${method}'s ${argument} argument should be its code (a function)`,
});

const tagsValidation: Validation = {
  predicate: ({ options }) =>
    options?.tags == null || typeof options.tags === "string",
  message: (method) =>
    `${method}'s tags option should be a tag expression (a string)`,
};

/** The runtime's: a test run hook's target is one of cucumber's (`on` left out, `"WORKER"`). */
const onValidation: Validation = {
  predicate: ({ options }) =>
    options?.on == null ||
    options.on === "WORKER" ||
    options.on === "COORDINATOR",
  message: (method) =>
    `${method}'s on option should be "WORKER" or "COORDINATOR"`,
};

const validations = {
  defineTestRunHook: [
    optionsValidation("first"),
    optionsTimeoutValidation,
    onValidation,
    fnValidation("second"),
  ],
  defineTestCaseHook: [
    optionsValidation("first", true),
    tagsValidation,
    optionsTimeoutValidation,
    fnValidation("second"),
  ],
  defineTestStepHook: [
    optionsValidation("first", true),
    tagsValidation,
    optionsTimeoutValidation,
    fnValidation("second"),
  ],
  defineStep: [
    {
      predicate: ({ pattern }) =>
        pattern instanceof RegExp || typeof pattern === "string",
      message: (method) =>
        `${method}'s first argument should be its expression (a string or a regular expression)`,
    },
    optionsValidation("second"),
    optionsTimeoutValidation,
    fnValidation("third"),
  ],
} satisfies Record<string, Validation[]>;

/**
 * Checks the arguments of a call to `method` (a definition of kind `fnName`): what's wrong with the
 * first invalid one is the user's error (`RuntimeError`).
 */
export const checkArguments = ({
  args,
  fnName,
  method,
}: {
  args: Args;
  fnName: keyof typeof validations;
  method: string;
}) => {
  const problem = validations[fnName]
    .find(({ predicate }) => !predicate(args))
    ?.message(method, args);
  if (problem !== undefined) {
    throw new RuntimeError(problem, { kind: "user" });
  }
};
