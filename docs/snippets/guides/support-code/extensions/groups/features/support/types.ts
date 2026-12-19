import { createExtension } from "@lotun/vitest-cucumber";
import type { World } from "./world.ts";

export const shopTypes = createExtension((eb) =>
  eb<World>().parameterType("money", {
    regexp: /\$\d+(?:\.\d{2})?/,
    transformer: (world, text) => ({
      amount: Number(text.slice(1)),
      currency: world.currency,
    }),
  }),
);
