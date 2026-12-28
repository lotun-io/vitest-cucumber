// A parameter type defined both ways, with `cucumberCompatibility()`: cucumber's
// `defineParameterType` of a name a builder's `.parameterType()` defines too (`defineSupport`'s or
// an extension's, recorded as the plugin's convention's `defineParameterType`:
// `../support/defineSupport.ts`) is dropped before the runtime is made (`./loadRuntime.ts`), the
// plugin's kept, and warned about once per name: code written for cucumber runs beside the
// plugin's unchanged, cucumber's steps given the plugin's parameter type (its transformer called
// the plugin's way, `{ world, signal }` first). The name alone is compared. A cucumber call without a name of
// its own (no options object, no string `name`) is kept: its reader's error. Anywhere.
import type { SupportCall } from "@lotun/cucumber-runtime";

/** A `defineParameterType` call's name, if its options have one. */
const nameOf = ({ args: [options] }: SupportCall) =>
  typeof options === "object" &&
  options !== null &&
  "name" in options &&
  typeof options.name === "string"
    ? options.name
    : undefined;

/** `convention`'s `defineParameterType` calls' names. */
const definedBy = (calls: readonly SupportCall[], convention: string) =>
  new Set(
    calls
      .filter(
        (call) =>
          call.method === "defineParameterType" &&
          call.convention === convention,
      )
      .map(nameOf),
  );

/** `calls` without cucumber's parameter types the plugin's support defines too, each warned (`warn`). */
export const withoutCucumberDuplicates = (
  calls: readonly SupportCall[],
  warn: (message: string) => void,
): SupportCall[] => {
  const plugin = definedBy(calls, "@lotun/vitest-cucumber");
  return calls.filter((call) => {
    const name =
      call.method === "defineParameterType" &&
      call.convention === "@cucumber/cucumber"
        ? nameOf(call)
        : undefined;
    if (name === undefined || !plugin.has(name)) {
      return true;
    }
    warn(
      `defineParameterType "${name}" is defined by parameterType too: that one is used`,
    );
    return false;
  });
};
