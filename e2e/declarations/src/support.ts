// A project's support (`defineSupport()`'s builder) and the functions taken from it, helpers
// keeping a stage of the builder (one naming what it extends), and extensions of the project's
// own, one making its World of another's: each inferred, never typed by hand.
import {
  type Builder,
  createExtension,
  defineSupport,
  type SupportBuilder,
} from "@lotun/vitest-cucumber";

export class World {
  count = 0;
}

export const empty = defineSupport();
export const support = defineSupport((sb) =>
  sb
    .context(() => ({ started: 1 }))
    .world(() => new World())
    .parameterType("n", { regexp: /\d+/ }, (_, s) => Number(s)),
);
export const {
  Given,
  When,
  Then,
  Before,
  After,
  BeforeStep,
  AfterStep,
  BeforeAll,
  AfterAll,
} = support;

// Stages of the builder, as helpers return them.
export const withWorld = (sb: Builder) =>
  sb.world(() => new World()).parameterType("label", { regexp: /\w+/ });
export const withCount = (eb: Builder) =>
  eb
    .world(() => new World())
    .parameterType(
      "twice",
      { regexp: /\d+/ },
      ({ world }, s) => Number(s) * world.count,
    );

// Makers, hooks and parameter types with a limit of their own, their signals kept.
export const withLimits = (sb: SupportBuilder) =>
  sb
    .timeouts({ step: 5_000, hook: 0, globalHook: 60_000 })
    .context({ timeout: 60_000 }, ({ signal }) => ({ stopped: signal }))
    .world({ timeout: "slowSetup" }, ({ context, signal }) => ({
      signals: [context.stopped, signal],
    }))
    .parameterType(
      "slow",
      {
        regexp: /\d+/,
        timeout: 2_000,
      },
      ({ signal }, s) => ({ last: Number(s), signal }),
    );
export const withDefaults = (sb: SupportBuilder) =>
  sb.timeouts({ step: 5_000 });
export const limited = defineSupport(withLimits);
limited.Before({ tags: "@slow", timeout: 5_000 }, ({ signal }) => {
  signal.throwIfAborted();
});
limited.Given("{slow} of {int}", { timeout: 60_000 }, (_, slow, count) => {
  slow.last += count;
});
limited.BeforeAll({ timeout: "slowHook" }, ({ context }) => {
  context.stopped.throwIfAborted();
});

export const twice = createExtension(withCount);
export const counting = createExtension((eb) =>
  eb
    .extend({ twice })
    .context(() => ({ runs: 0 }))
    .world(({ extensions }) => ({ twice: extensions.twice }))
    .define(({ Given: given, BeforeAll: beforeAll }) => {
      given("{twice} more", ({ world }, n) => {
        world.twice.count += n;
      });
      beforeAll(({ context }) => {
        context.runs += 1;
      });
    }),
);
// A stage naming what it extends, as a helper returns it.
export const withCounting = (sb: Builder) =>
  sb.extend({ counting, again: twice });
export const extended = defineSupport((sb) =>
  withCounting(sb)
    .world(({ extensions }) => extensions.counting)
    .define(({ Then }) => {
      Then("{twice} counted", ({ world }, n) => {
        world.twice.count -= n;
      });
    }),
);
