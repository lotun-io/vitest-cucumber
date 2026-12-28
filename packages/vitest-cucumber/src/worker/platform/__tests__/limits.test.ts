// A `timeout` that's a Vitest tag's name (`../limits.ts`), checked as the support code loads
// (`../loadRuntime.ts`): wherever it's written, one that's no tag's or a tag's without a `timeout` is
// the plugin's one error, at its call. What the limits are: `../../vitest/__tests__/limits.test.ts`.
import { describe, expect, test } from "vitest";
import type { SupportBuilder } from "../../../types/api.ts";
import { createExtension, defineSupport } from "../../support/defineSupport.ts";
import { createLimits } from "../limits.ts";
import { loadRuntime } from "../loadRuntime.ts";

const { withTagTimeouts, checkDefaults } = createLimits(() => ({
  hookTimeout: 3_000,
  testTimeout: 7_000,
  tags: [
    { name: "@slow", timeout: 20_000 },
    { name: "@zero", timeout: 0 },
    // A page's `Infinity`, its config JSON.
    { name: "@none", timeout: null as never },
    // As the plugin declares a feature's tag.
    { name: "@plain" },
  ],
}));

/** The error the support code `build` makes is refused with, if it is. */
const refusal = async (build: (sb: SupportBuilder) => void) => {
  try {
    await loadRuntime({
      feature: {
        cwd: "/project",
        options: { dryRun: false, strict: true, worldParameters: {} },
      },
      importSupport: () => {
        defineSupport((sb) => {
          build(sb);
          return sb;
        });
        return Promise.resolve();
      },
      host: {
        environment: {},
        locate: () => (stacks) =>
          Promise.resolve(
            stacks.map(() => ({ uri: "steps.ts", line: 1, column: 1 })),
          ),
        warn: () => {},
        conventions: withTagTimeouts,
        checkDefaults,
      },
    });
  } catch (error) {
    return error as Error;
  }
  return undefined;
};

const code = () => {};

/** Each place a `timeout` is written, as its error names it. */
const places: [
  string,
  (sb: SupportBuilder, timeout: number | string) => void,
][] = [
  [
    "Given's timeout option",
    (sb, timeout) => {
      sb.define(({ Given }) => {
        Given("a step", { timeout }, code);
      });
    },
  ],
  ...(["Before", "After", "BeforeStep", "AfterStep"] as const).map(
    (method): (typeof places)[number] => [
      `${method}'s timeout option`,
      (sb, timeout) => {
        sb.define((support) => {
          support[method]({ timeout }, code);
        });
      },
    ],
  ),
  ...(["BeforeAll", "AfterAll"] as const).map(
    (method): (typeof places)[number] => [
      `${method}'s timeout option`,
      (sb, timeout) => {
        sb.define((support) => {
          support[method]({ timeout }, code);
        });
      },
    ],
  ),
  [
    "world's timeout option",
    (sb, timeout) => {
      sb.world({ timeout }, () => ({}));
    },
  ],
  [
    "context's timeout option",
    (sb, timeout) => {
      sb.context({ timeout }, () => ({}));
    },
  ],
  [
    'parameterType("card")\'s timeout option',
    (sb, timeout) => {
      sb.parameterType("card", { regexp: /x/, timeout }, () => 1);
    },
  ],
  ...(["step", "hook", "globalHook"] as const).map(
    (name): (typeof places)[number] => [
      `timeouts' ${name}`,
      (sb, timeout) => {
        sb.timeouts({ [name]: timeout });
      },
    ],
  ),
  [
    "After's timeout option",
    (sb, timeout) => {
      sb.extend({
        shop: createExtension((eb) =>
          eb.define(({ After }) => {
            After({ timeout }, code);
          }),
        ),
      });
    },
  ],
];

describe("a `timeout` that's a tag's name", () => {
  test.for(places)(
    "%s: no such tag, or one without a `timeout`, the same error at its call",
    async ([what, write]) => {
      // `slow`: a name as written, its `@` missing.
      for (const tag of ["@unknown", "slow", "@plain", ""]) {
        const error = await refusal((sb) => {
          write(sb, tag);
        });
        expect(error?.message).toBe(
          `[@lotun/vitest-cucumber] ${what} "${tag}" should be a tag with a timeout.\n  Add it to \`tags\` in your Vitest config: { name: "${tag}", timeout: 30_000 }`,
        );
        expect(error?.stack).toMatch(
          /timeout: 30_000 \}\n\s+at .*platform\/__tests__\/limits\.test\.ts/,
        );
      }
    },
  );

  test.for(places)(
    "%s: a tag with one, a `0` too, and a number are taken",
    async ([, write]) => {
      for (const timeout of ["@slow", "@zero", "@none", 0, 50]) {
        expect(
          await refusal((sb) => {
            write(sb, timeout);
          }),
        ).toBeUndefined();
      }
    },
  );
});
