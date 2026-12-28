// A support code call's arguments as cucumber reads them (13.3.0's builder,
// `lib/support_code_library_builder/index.ts`: a step's `(pattern, options?, code)`, a hook's
// `(options, code)`, `(code)` or, with tags, `(tags, code)`), with its validation
// (`./validateArguments.ts`), and a parameter type's with cucumber's defaults
// (`build_parameter_type.ts`), its options an object. A wrong call throws the user's error
// (`RuntimeError`). Cucumber's convention's reading (`./cucumber.ts`), and what
// `@lotun/vitest-cucumber`'s builds its own on (`./vitestCucumber.ts`). Anywhere.
import type {
  ParameterTypeArguments,
  RunHookArguments,
  RunHookTarget,
  ScenarioHookArguments,
  StepArguments,
  StepHookArguments,
} from "../types/convention.ts";
import type { Code } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { checkArguments } from "./validateArguments.ts";

type Options = Record<string, unknown>;

/**
 * Cucumber's timeout as the runtime's: a negative one is none (`0`), its `0` at once: the shortest, 1 ms
 * (what Node's timers make of `0`).
 */
export const cucumberTimeout = (timeout: number) =>
  timeout >= 0 ? Math.max(timeout, 1) : 0;

/** `options`' `timeout`: `null` is none given, as for cucumber (`valueOrDefault`). */
const timeoutOf = ({ timeout }: Options) =>
  (timeout ?? undefined) as number | undefined;

/** A hook's `(options, code)`, `(code)` or, with tags, `(tags, code)`. */
const hookArguments = (args: unknown[], withTags: boolean) => {
  let [options, code] = args;
  if (withTags && typeof options === "string") {
    options = { tags: options };
  } else if (typeof options === "function") {
    code = options;
    options = {};
  }
  return { options: options as Options, code: code as Code };
};

export const stepArguments = (
  method: string,
  args: unknown[],
): StepArguments => {
  const [pattern] = args;
  let [, options, code] = args;
  if (typeof options === "function") {
    code = options;
    options = {};
  }
  checkArguments({
    args: { code, pattern, options: options as Options },
    fnName: "defineStep",
    method,
  });
  const { wrapperOptions } = options as Options;
  return {
    pattern: pattern as string | RegExp,
    code: code as Code,
    timeout: timeoutOf(options as Options),
    wrapperOptions,
  };
};

export const scenarioHookArguments = (
  method: string,
  args: unknown[],
): ScenarioHookArguments => {
  const { options, code } = hookArguments(args, true);
  checkArguments({
    args: { code, options },
    fnName: "defineTestCaseHook",
    method,
  });
  return {
    code,
    timeout: timeoutOf(options),
    name: options.name as string | undefined,
    tags: options.tags as string | undefined,
  };
};

export const stepHookArguments = (
  method: string,
  args: unknown[],
): StepHookArguments => {
  const { options, code } = hookArguments(args, true);
  checkArguments({
    args: { code, options },
    fnName: "defineTestStepHook",
    method,
  });
  return {
    code,
    timeout: timeoutOf(options),
    tags: options.tags as string | undefined,
  };
};

export const runHookArguments = (
  method: string,
  args: unknown[],
): RunHookArguments => {
  const { options, code } = hookArguments(args, false);
  checkArguments({
    args: { code, options },
    fnName: "defineTestRunHook",
    method,
  });
  return {
    code,
    timeout: timeoutOf(options),
    name: options.name as string | undefined,
    // Cucumber's default (`TestRunHookDefinition`).
    on: (options.on as RunHookTarget | undefined) ?? "WORKER",
  };
};

export const parameterTypeArguments = (
  method: string,
  args: unknown[],
): ParameterTypeArguments => {
  const [options] = args;
  // The runtime's own check: cucumber reads a missing one's properties, a bare TypeError.
  if (typeof options !== "object" || options === null) {
    throw new RuntimeError(
      `${method}'s first argument should be its options (an object)`,
      { kind: "user" },
    );
  }
  const { name, regexp, transformer, useForSnippets, preferForRegexpMatch } =
    options as Options;
  return {
    name: name as string,
    regexp: regexp as RegExp | string | RegExp[] | string[],
    transformer: transformer as ((...match: string[]) => unknown) | undefined,
    // Cucumber's defaults (`build_parameter_type.ts`).
    useForSnippets: typeof useForSnippets === "boolean" ? useForSnippets : true,
    preferForRegexpMatch:
      typeof preferForRegexpMatch === "boolean" ? preferForRegexpMatch : false,
    // Cucumber's has none.
    timeout: undefined,
  };
};
