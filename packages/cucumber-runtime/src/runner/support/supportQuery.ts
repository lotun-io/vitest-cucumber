// The support code's messages (its library's: parameter types, step definitions, hooks, undefined
// parameter types, `./supportCodeLibrary.ts`), read once as the support code is built
// (`./supportCode.ts`), then looked up by every run's query (`../results/runQuery.ts`), never copied or
// written again. Anywhere.
import type {
  Envelope,
  Hook,
  ParameterType,
  StepDefinition,
  UndefinedParameterType,
} from "@cucumber/messages";
import type { SupportQuery } from "../../types/query.ts";

/** The support code's query: `envelopes` read and kept. */
export const createSupportQuery = (
  envelopes: readonly Envelope[],
): SupportQuery => {
  const parameterTypes: ParameterType[] = [];
  const undefinedParameterTypes: UndefinedParameterType[] = [];
  const hooks = new Map<string, Hook>();
  const stepDefinitions = new Map<string, StepDefinition>();
  for (const envelope of envelopes) {
    if (envelope.parameterType) {
      parameterTypes.push(envelope.parameterType);
    } else if (envelope.stepDefinition) {
      stepDefinitions.set(envelope.stepDefinition.id, envelope.stepDefinition);
    } else if (envelope.hook) {
      hooks.set(envelope.hook.id, envelope.hook);
    } else if (envelope.undefinedParameterType) {
      undefinedParameterTypes.push(envelope.undefinedParameterType);
    }
  }
  return {
    envelopes: () => envelopes,
    parameterTypes: () => parameterTypes,
    undefinedParameterTypes: () => undefinedParameterTypes,
    stepDefinition: (id) => stepDefinitions.get(id),
    hook: (id) => hooks.get(id),
  };
};
