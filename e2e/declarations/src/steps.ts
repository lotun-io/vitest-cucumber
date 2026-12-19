// A step package: an extension (`createExtension`'s), its parameter types and steps the package's
// own, its World the type it names.
import { createExtension } from "@lotun/vitest-cucumber";

export const steps = createExtension((eb) =>
  eb<{ count: number }>()
    .parameterType("n", {
      regexp: /\d+/,
      transformer: (_world, s) => Number(s),
    })
    .define(({ Given }) => {
      Given("{n} more", (world, n) => {
        world.count += n;
      });
    }),
);
