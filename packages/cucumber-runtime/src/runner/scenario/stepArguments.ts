// A step's arguments: the values its expression's arguments have, a parameter type's made by its
// transformer. The transformers all start at once, as cucumber's do (`Promise.all`), each user code
// of its own (`../code/userCode.ts`: its limit, its signal), given its own builder's World whichever
// step uses it (`transformerThis`, else the scenario's World as `this`). An argument without one (a
// built-in type's, a type without a transformer) is just its value. Each is on its own, as a hook is:
// one that fails stops no other, all are waited for, and every failure is the step's. Anywhere.
import type { Argument } from "@cucumber/cucumber-expressions";
import type { StepInfo } from "../../types/around.ts";
import type { ParameterTypeCall } from "../../types/supportCode.ts";
import {
  functionLimit,
  runUserCode,
  type FunctionOutcome,
} from "../code/userCode.ts";
import { failuresOf, type FunctionFailure } from "../results/failure.ts";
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

/**
 * The values of `args`, `step`'s, and the failures of those that failed (the values are of no use then):
 * in the arguments' order, what the cancel stopped after the others (the first is what the step says),
 * an error that several failed with (the cancel's reason, an uncaught one) once.
 */
export const stepArguments = async (
  args: readonly Argument[],
  step: StepInfo,
  attempt: Attempt,
): Promise<{ values: unknown[]; failed: FunctionFailure[] }> => {
  const { bounds, world, worlds, scenarioTime } = attempt;
  const outcomeOf = async (arg: Argument): Promise<FunctionOutcome> => {
    const transformer = transformerOf(arg, attempt);
    if (!transformer) {
      return { result: arg.getValue(world) };
    }
    const { name, call } = transformer;
    return runUserCode({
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
      bounds,
      callback: false,
    });
  };
  const values: unknown[] = [];
  const failed: FunctionFailure[] = [];
  const cancelled: FunctionFailure[] = [];
  for (const outcome of await Promise.all(args.map(outcomeOf))) {
    if (!outcome.failure) {
      values.push(outcome.result);
    } else {
      (outcome.failure.stopped ? cancelled : failed).push(
        ...failuresOf(outcome).filter(
          ({ failure: { value } }) =>
            ![...failed, ...cancelled].some(
              ({ failure }) => failure.value === value,
            ),
        ),
      );
    }
  }
  return { values, failed: [...failed, ...cancelled] };
};
