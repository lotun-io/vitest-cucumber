// A parameter type defined both ways (`../parameterTypes.ts`): cucumber's dropped where
// `.parameterType()` defines its name too, warned; cucumber's steps then given the plugin's.
import { createRuntime, type SupportCall } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import { pluginRuntimeOptions } from "../conventions.ts";
import { withoutCucumberDuplicates } from "../parameterTypes.ts";

const call = (
  method: string,
  args: unknown[],
  convention = "@cucumber/cucumber",
): SupportCall => ({ method, args, convention });

/** `.parameterType()`'s parameter type, as it records it. */
const plugin = (name: string, transformer: unknown) =>
  call(
    "defineParameterType",
    [{ name, regexp: /red|blue/, transformer }],
    "@lotun/vitest-cucumber",
  );

/** Cucumber's `defineParameterType` call. */
const cucumber = (options: unknown) => call("defineParameterType", [options]);

/** `calls` filtered, and the warnings given. */
const filtered = (calls: SupportCall[]) => {
  const warnings: string[] = [];
  const kept = withoutCucumberDuplicates(calls, (message) => {
    warnings.push(message);
  });
  return { kept, warnings };
};

test("cucumber's of a name .parameterType() has is dropped, warned; by its name alone", () => {
  const ours = plugin("color", () => "ours");
  const { kept, warnings } = filtered([
    cucumber({ name: "color", regexp: /green/ }),
    ours,
  ]);
  expect(kept).toEqual([ours]);
  expect(warnings).toEqual([
    `defineParameterType "color" is defined by parameterType too: that one is used`,
  ]);
});

test("every other call kept, nothing warned: another name, two of cucumber's, one without a name", () => {
  const calls = [
    plugin("color", () => "ours"),
    cucumber({ name: "size", regexp: /S|M/ }),
    cucumber({ name: "shape", regexp: /round/ }),
    cucumber({ name: "shape", regexp: /square/ }),
    cucumber({ regexp: /x/ }),
    cucumber("color"),
  ];
  expect(filtered(calls)).toEqual({ kept: calls, warnings: [] });
});

test("cucumber's step given the plugin's parameter type, its transformer given `{ world }` first", async () => {
  const { gherkin } = planOf(
    "Feature: Paint\n\n  Scenario: Red\n    Given a red wall\n",
    "features/paint.feature",
    "en",
  );
  const pickle = gherkin?.pickles[0];
  if (!gherkin || !pickle) {
    throw new Error("no scenario");
  }
  const seen: unknown[] = [];
  const { kept } = filtered([
    call("makeWorld", [() => ({ name: "world" })], "@lotun/vitest-cucumber"),
    cucumber({
      name: "color",
      regexp: /red|blue/,
      transformer: (match: string) => `cucumber's ${match}`,
    }),
    plugin(
      "color",
      ({ world }: { world: { name: string } }, match: string) =>
        `${world.name}'s ${match}`,
    ),
    call("Given", ["a {color} wall", (color: string) => void seen.push(color)]),
  ]);
  const run = await createRuntime({
    calls: kept,
    ...pluginRuntimeOptions(() => undefined),
  }).runScenario({ gherkinDocument: gherkin.document, pickle });
  expect(run.success).toBe(true);
  expect(seen).toEqual(["world's red"]);
});
