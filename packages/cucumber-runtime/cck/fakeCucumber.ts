// The kit's samples' `@cucumber/fake-cucumber` (the package's Vitest config aliases it here): its
// functions record each call as the runtime's support call (`SupportCall`), its location the
// sample's line it was made on (its stack, which Vitest maps to the sample's source). Cucumber's
// calling convention (`this` the World), or the plugin's (`"@lotun/vitest-cucumber"`: one object
// first, `{ world, … }`), each call's code then adapted to it (`hookAsLotun`, `stepAsLotun`, …),
// doing what the sample's code does, and the call written in
// that convention's forms (`argsIn`): the kit's samples, written
// for cucumber, check the runtime's `"@lotun/vitest-cucumber"` convention too. One sample's support code loads at a
// time (`recordSupport`).
import type { PickleStep } from "@cucumber/messages";
import { DataTable } from "../src/cucumber/dataTable.ts";
import type {
  InvocationScenario,
  PresetName,
} from "../src/types/convention.ts";
import type { DocString } from "../src/types/docString.ts";
import type {
  Code,
  DefinitionLocation,
  SupportCall,
} from "../src/types/supportCode.ts";

/** The calls of the support code loading, if one is, and the convention they're recorded in. */
let recording: { calls: SupportCall[]; convention: PresetName } | undefined;

/** What a sample's code `returned`, `"skipped"` or `"pending"` said as the plugin's code says it. */
const said = (returned: unknown, { skip, pending }: InvocationScenario) =>
  returned === "skipped"
    ? skip()
    : returned === "pending"
      ? pending()
      : returned;

/** The same, awaited if it's a promise. */
const ended = (returned: unknown, scenario: InvocationScenario) =>
  returned instanceof Promise
    ? returned.then((value) => said(value, scenario))
    : said(returned, scenario);

/**
 * A sample's scenario or step hook code (cucumber's: `this` the World, then its hook parameter) as a
 * `"@lotun/vitest-cucumber"` hook's, which gets `{ world, scenario, step, result }`: called with
 * the World as `this`, and a hook parameter as cucumber's, made of the others.
 */
const hookAsLotun = (code: Code): Code =>
  function (
    this: unknown,
    {
      world,
      scenario,
      step,
      ...outcome
    }: {
      world: unknown;
      scenario: InvocationScenario;
      step?: { pickle: PickleStep };
    },
  ) {
    const { pickle, gherkinDocument } = scenario;
    return ended(
      code.call(world, {
        pickle,
        gherkinDocument,
        ...(step && { pickleStep: step.pickle }),
        ...outcome,
      }),
      scenario,
    );
  };

/** A sample's run hook code (`this` the run's context) as a `{ context }` one's. */
const runHookAsLotun = (code: Code): Code =>
  function (this: unknown, { context }: { context: unknown }) {
    return code.call(context);
  };

/** A sample's transformer (`this` the World) as a `({ world }, ...match)` one's. */
const transformerOf = (code: Code): Code =>
  function (this: unknown, { world }: { world: unknown }, ...match: unknown[]) {
    return code.call(world, ...match);
  };

/** A parameter type's options with its transformer adapted (`"@lotun/vitest-cucumber"`: `{ world }` first). */
const transformerAsLotun = (options: unknown) => {
  if (
    typeof options !== "object" ||
    options === null ||
    !("transformer" in options) ||
    typeof options.transformer !== "function"
  ) {
    return options;
  }
  return {
    ...options,
    transformer: transformerOf(options.transformer as Code),
  };
};

/** Where a step's data table or doc string stands among the two, if the step has both. */
const indexOf = ({ argumentIndex }: { argumentIndex?: number }) =>
  argumentIndex ?? Number.MAX_SAFE_INTEGER;

/**
 * A sample's step code as a `"@lotun/vitest-cucumber"` step's: its first object's `world` as `this`,
 * its `step`'s `dataTable` and `docString` given back after the expression's arguments as cucumber
 * gives them, those the step has, in their `argumentIndex`'s order, its doc string as its text.
 */
const stepAsLotun = (code: Code): Code =>
  function (
    this: unknown,
    {
      world,
      scenario,
      step,
    }: {
      world: unknown;
      scenario: InvocationScenario;
      step: {
        pickle: PickleStep;
        dataTable?: DataTable;
        docString?: DocString;
      };
    },
    ...args: unknown[]
  ) {
    return ended(
      code.call(
        world,
        ...args,
        ...Object.entries(step.pickle.argument ?? {})
          .toSorted(([, a], [, b]) => indexOf(a) - indexOf(b))
          .map(([key]) =>
            key === "docString" ? step.docString?.content : step.dataTable,
          ),
      ),
      scenario,
    );
  };

const stepMethods = new Set(["Given", "When", "Then", "defineStep"]);
const runHookMethods = new Set(["BeforeAll", "AfterAll"]);

/** A hook's tags, as cucumber reads them: its first argument as a string, or its `tags` option. */
const tagsOf = ([first]: unknown[]): unknown =>
  typeof first === "string"
    ? first
    : typeof first === "object" && first !== null && "tags" in first
      ? first.tags
      : undefined;

/**
 * `args` of a call of `method` in `convention`: in `"@lotun/vitest-cucumber"`, its code (its last
 * function) adapted and the call written as that convention's API takes it: a step's
 * `(pattern, code)`, a run hook's `(code)`, another hook's `(code)` or `({ tags }, code)` (what
 * else the sample gives, a hook's name, an empty options object, isn't that API's).
 */
const argsIn = (method: string, args: unknown[], convention: PresetName) => {
  if (convention === "@cucumber/cucumber") {
    return args;
  }
  if (method === "defineParameterType") {
    return args.map(transformerAsLotun);
  }
  const code = args.findLast((arg) => typeof arg === "function") as Code;
  if (stepMethods.has(method)) {
    return [args[0], stepAsLotun(code)];
  }
  if (runHookMethods.has(method)) {
    return [runHookAsLotun(code)];
  }
  const tags = tagsOf(args);
  return tags === undefined
    ? [hookAsLotun(code)]
    : [{ tags }, hookAsLotun(code)];
};

/** The first frame in a kit sample's file: its file's name, its line and column. */
const locationOf = (
  stack: string | undefined,
): DefinitionLocation | undefined => {
  for (const line of stack?.split("\n") ?? []) {
    const frame =
      /([^\s()]+\/compatibility-kit\/features\/[^\s():?]+\.ts)(?:\?[^\s():]*)?:(\d+):(\d+)/.exec(
        line,
      );
    if (frame) {
      const [, file = "", row = "0", column = "0"] = frame;
      return {
        uri: file.split("/").at(-1) ?? file,
        line: Number(row),
        column: Number(column),
      };
    }
  }
  return undefined;
};

/** A recording function for cucumber's `method`. */
const record =
  (method: string) =>
  (...args: unknown[]) => {
    if (!recording) {
      throw new Error(`${method} called while no sample's support code loads`);
    }
    const location = locationOf(new Error().stack);
    const { convention } = recording;
    recording.calls.push({
      method,
      args: argsIn(method, args, convention),
      convention,
      ...(location && { location }),
    });
  };

/** Records the calls `load` makes (a sample's support code as it's imported), in `convention`. */
export const recordSupport = async (
  load: () => Promise<unknown>,
  convention: PresetName = "@cucumber/cucumber",
) => {
  recording = { calls: [], convention };
  try {
    await load();
    return recording.calls;
  } finally {
    recording = undefined;
  }
};

export const Given = record("Given");
export const When = record("When");
export const Then = record("Then");
export const Before = record("Before");
export const After = record("After");
export const BeforeAll = record("BeforeAll");
export const AfterAll = record("AfterAll");
export const BeforeStep = record("BeforeStep");
export const AfterStep = record("AfterStep");
/** The reference implementation's `ParameterType`: cucumber's `defineParameterType`. */
export const ParameterType = record("defineParameterType");
export { DataTable };

/** The reference implementation's exceptions (their samples are left out: `./known.ts`). */
export class PendingException extends Error {}
export class SkippedException extends Error {}
