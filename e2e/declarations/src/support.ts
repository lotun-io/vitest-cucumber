// A project's support (`defineSupport()`'s builder) and the functions taken from it, a helper
// keeping a stage of each builder, and an extension of the project's own: each inferred, never
// typed by hand.
import {
  createExtension,
  defineSupport,
  type ExtensionBuilder,
  type SupportBuilder,
} from "@lotun/vitest-cucumber";

export class World {
  count = 0;
}

export const empty = defineSupport();
export const support = defineSupport((sb) =>
  sb({
    context: () => ({ started: 1 }),
    world: () => new World(),
  }).parameterType("n", {
    regexp: /\d+/,
    transformer: (_world, s) => Number(s),
  }),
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

// A stage of each builder, as a helper returns it.
export const withWorld = (sb: SupportBuilder) =>
  sb({ world: () => new World() }).parameterType("label", { regexp: /\w+/ });
export const withCount = (eb: ExtensionBuilder) =>
  eb<World>().parameterType("twice", {
    regexp: /\d+/,
    transformer: (world, s) => Number(s) * world.count,
  });

export const counting = createExtension((eb) =>
  eb<World>()
    .extend(createExtension(withCount))
    .define(({ Given: given }) => {
      given("{twice} more", (world, n) => {
        world.count += n;
      });
    }),
);
