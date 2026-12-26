// A step's arguments: the values its expression's arguments have, a parameter type's made by its
// transformer. The transformers all start at once, as cucumber's do (`Promise.all`), each user code
// of its own (`../code/userCode.ts`: its limit, its signal), given its own builder's World whichever
// step uses it (`transformerThis`, else the scenario's World as `this`). An argument without one (a
// built-in type's, a type without a transformer) is just its value. The first to fail fails the
// step, once the others, their signals aborted, ended (waited for as any stopped function).
// Anywhere.
import type { Argument } from "@cucumber/cucumber-expressions";
import type { StepInfo } from "../../types/around.ts";
import type { ParameterTypeCall } from "../../types/supportCode.ts";
import {
  type FailedOutcome,
  functionLimit,
  runUserCode,
} from "../code/userCode.ts";
import type { Attempt } from "./attempt.ts";

/** `arg`'s transformer to run (its parameter type's call, none a host's own), if it has one. */
const transformerOf = (
  arg: Argument,
  { support, environment }: Attempt,
): { name: string | undefined; call?: ParameterTypeCall } | undefined => {
  const { name } = arg.getParameterType();
  const call =
    name === undefined ? undefined : support.parameterTypes.get(name);
  if (call) {
    return call.transforms ? { name, call } : undefined;
  }
  return environment.parameterTypes.some(
    (own) => own.name === name && own.transformer !== undefined,
  )
    ? { name }
    : undefined;
};

/** The values of `args`, `step`'s, or the first failure. */
export const stepArguments = async (
  args: readonly Argument[],
  step: StepInfo,
  attempt: Attempt,
): Promise<unknown[] | FailedOutcome> => {
  const { bounds, world, worlds, scenarioTime } = attempt;
  const { signal } = bounds;
  // The transformers' own cancel: the run's, or one of them failing.
  const group = new AbortController();
  const cancel = () => {
    group.abort(signal?.reason);
  };
  let firstFailure: FailedOutcome | undefined;
  const valueOf = async (arg: Argument) => {
    const transformer = transformerOf(arg, attempt);
    if (!transformer) {
      return arg.getValue(world);
    }
    const { name, call } = transformer;
    const outcome = await runUserCode({
      fn: (thisArg) => arg.getValue(thisArg),
      call: (own) => ({
        args: [
          call?.rules.transformerThis
            ? call.rules.transformerThis(worlds.of(call.builder), own)
            : world,
        ],
        thisArg: undefined,
      }),
      definition: {
        kind: "ParameterType",
        name,
        text: arg.group.value,
        ...(call && { sourceReference: call.sourceReference }),
        step,
      },
      limitOf: functionLimit({
        kind: "hook",
        own: call?.ownTimeout,
        fallback: bounds.timeouts.hook,
        shares: () => scenarioTime,
      }),
      bounds: { ...bounds, signal: group.signal },
      callback: false,
    });
    if (outcome.failure) {
      firstFailure ??= outcome;
      group.abort(
        new Error("another argument of the step failed", {
          cause: outcome.failure.value,
        }),
      );
      return undefined;
    }
    return outcome.result;
  };
  signal?.addEventListener("abort", cancel);
  try {
    const values = await Promise.all(args.map(valueOf));
    return firstFailure ?? values;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
};
