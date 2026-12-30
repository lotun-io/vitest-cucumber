// A host's feature runner (`../featureRunner.ts`): the support code loaded once (a failed load
// kept), BeforeAll once and its outcome kept until AfterAll, AfterAll only after BeforeAll (then
// BeforeAll again), a scenario by its Gherkin line, each run's outcome given, never thrown.
import { RuntimeError } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { planOf } from "../../../core/feature/plan.ts";
import type { Feature } from "../../../types/feature.ts";
import {
  AfterAll,
  BeforeAll,
  defineSupport,
  Given,
} from "../../support/defineSupport.ts";
import { createFeatureRunner } from "../featureRunner.ts";
import type { Host } from "../host.ts";

const uri = "features/cart.feature";
const { gherkin } = planOf(
  `Feature: Cart

  Scenario: Paying
    Given a cart

  Scenario: Empty
    Given an empty cart
`,
  uri,
  "en",
);
if (!gherkin) {
  throw new Error("the feature has no plan");
}
const feature: Feature = {
  cwd: "/project",
  uri,
  gherkin,
  options: { dryRun: false, strict: true, worldParameters: {} },
};
/** The scenarios' lines. */
const paying = 3;
const empty = 6;

/** A host whose calls are each at a line of `features/steps.ts`. */
const host: Host = {
  environment: {},
  locate: () => (stacks) =>
    Promise.resolve(
      stacks.map((_, index) => ({
        uri: "features/steps.ts",
        line: index + 1,
        column: 1,
      })),
    ),
  warn: () => {},
};

/**
 * A runner whose support code is `define`'s calls, and how often the support code was asked for
 * and imported.
 */
const runnerOf = (define: () => void, owner?: string) => {
  const counted = { asked: 0, imported: 0 };
  const runner = createFeatureRunner({
    host,
    owner,
    support: () => {
      counted.asked += 1;
      return Promise.resolve({
        run: feature,
        importSupport: () => {
          counted.imported += 1;
          define();
          return Promise.resolve();
        },
      });
    },
  });
  return { runner, counted };
};

const options = { colors: false };

test("a scenario that passes: no failures, no skip; the support code asked for and imported once", async () => {
  const { runner, counted } = runnerOf(() => {
    Given("a cart", () => {});
    Given("an empty cart", () => {});
  });
  expect(await runner.runScenario(feature, paying, options)).toEqual({});
  expect(await runner.runScenario(feature, empty, options)).toEqual({});
  expect(counted).toEqual({ asked: 1, imported: 1 });
});

test("a scenario that fails: its failure given, not thrown, at its step's line", async () => {
  const error = new Error("no cart");
  const { runner } = runnerOf(() => {
    Given("a cart", () => {
      throw error;
    });
  });
  const outcome = await runner.runScenario(feature, paying, options);
  expect(outcome).toEqual({
    failures: [
      {
        value: error,
        frame: { file: "/project/features/cart.feature", line: 4, column: 5 },
      },
    ],
  });
});

test("an undefined step: the failure names it", async () => {
  const { runner } = runnerOf(() => {
    Given("a cart", () => {});
  });
  const outcome = await runner.runScenario(feature, empty, options);
  expect(
    "failures" in outcome && (outcome.failures[0]?.value as Error).message,
  ).toContain("Undefined steps");
});

test("a load that fails: kept, every caller's error, the support code imported once", async () => {
  const { runner, counted } = runnerOf(() => {
    defineSupport();
    defineSupport();
  });
  const first = await runner.load().catch((error: unknown) => error);
  expect((first as Error).message).toContain("defineSupport is called twice");
  await expect(runner.load()).rejects.toBe(first);
  await expect(runner.runScenario(feature, paying, options)).rejects.toBe(
    first,
  );
  await expect(runner.beforeAll()).rejects.toBe(first);
  expect(counted).toEqual({ asked: 1, imported: 1 });
});

test("BeforeAll once, its outcome kept; AfterAll after it, then BeforeAll again", async () => {
  const ran: string[] = [];
  const { runner } = runnerOf(() => {
    BeforeAll(() => {
      ran.push("BeforeAll");
    });
    AfterAll(() => {
      ran.push("AfterAll");
    });
  });
  expect(await runner.afterAll()).toBeUndefined();
  const outcome = await runner.beforeAll();
  expect(outcome).toEqual({});
  expect(await runner.beforeAll()).toBe(outcome);
  expect(await runner.afterAll()).toEqual({});
  expect(await runner.afterAll()).toBeUndefined();
  await runner.beforeAll();
  expect(ran).toEqual(["BeforeAll", "AfterAll", "BeforeAll"]);
});

test("BeforeAll again after AfterAll: with a context of its own, not the one AfterAll closed", async () => {
  const seen: boolean[] = [];
  const { runner } = runnerOf(() => {
    defineSupport((sb) =>
      sb
        .context(() => ({ open: true }))
        .define((support) => {
          support.BeforeAll(({ context }) => {
            seen.push(context.open);
          });
          support.AfterAll(({ context }) => {
            context.open = false;
          });
        }),
    );
  });
  await runner.beforeAll();
  await runner.afterAll();
  await runner.beforeAll();
  expect(seen).toEqual([true, true]);
});

test("BeforeAll that fails: its failures given, the same each time", async () => {
  const error = new Error("no database");
  const { runner } = runnerOf(() => {
    BeforeAll(() => {
      throw error;
    });
  });
  const outcome = await runner.beforeAll();
  expect(outcome).toEqual({ failures: [{ value: error }] });
  expect(await runner.beforeAll()).toBe(outcome);
});

test("the runtime's own error is the plugin's once it's made: what a late `scenario.skip()` throws, what an After hook gets", async () => {
  const late =
    "scenario.skip() was called after its step or hook ended, await what calls it, and use the running step's or hook's own scenario";
  let kept: { skip: () => never } | undefined;
  let thrown: unknown;
  let errors: Error[] = [];
  const { runner } = runnerOf(() => {
    const support = defineSupport();
    support.Given("a cart", ({ scenario }) => {
      kept = scenario;
    });
    support.Given("an empty cart", () => {
      try {
        kept?.skip();
      } catch (error) {
        thrown = error;
        throw error;
      }
    });
    support.After(({ result }) => {
      ({ errors } = result);
    });
  });
  await runner.runScenario(feature, paying, options);
  const outcome = await runner.runScenario(feature, empty, options);
  expect(thrown).toMatchObject({
    message: `[@lotun/vitest-cucumber] ${late}`,
  });
  expect(errors).toEqual([thrown]);
  expect(outcome).toMatchObject({ failures: [{ value: thrown }] });
  // A runtime's error would be printed with its `kind`.
  expect(thrown).not.toHaveProperty("kind");
});

test("a host's own `transformError`: its error, as the plugin shows it", async () => {
  const { runner } = runnerOf(() => {
    Given("a cart", () => {
      throw new Error("no cart");
    });
  });
  for (const [given, message] of [
    [new Error("the host's"), "the host's"],
    [
      new RuntimeError("the runtime's", { kind: "user" }),
      "[@lotun/vitest-cucumber] the runtime's",
    ],
  ] as const) {
    expect(
      await runner.runScenario(feature, paying, {
        ...options,
        transformError: () => given,
      }),
    ).toMatchObject({ failures: [{ value: { message } }] });
  }
});

test("no scenario at the line: the owner's internal error, the support code not loaded", async () => {
  const { runner, counted } = runnerOf(() => {}, "@lotun/storybook-cucumber");
  expect(() => runner.scenarioAt(feature, 99)).toThrow(
    "[@lotun/storybook-cucumber] no scenario at features/cart.feature:99",
  );
  await expect(runner.runScenario(feature, 99, options)).rejects.toThrow(
    "no scenario at features/cart.feature:99",
  );
  expect(counted).toEqual({ asked: 0, imported: 0 });
});
