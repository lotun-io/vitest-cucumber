// A step package: an extension (`createExtension`'s), its own World, its parameter types and steps
// the package's own.
import { createExtension } from "@lotun/vitest-cucumber";

export const steps = createExtension((eb) =>
  eb
    .world(() => ({ count: 0 }))
    .parameterType("n", { regexp: /\d+/ }, (_, s) => Number(s))
    .define(({ Given }) => {
      Given("{n} more", ({ world }, n) => {
        world.count += n;
      });
    }),
);
