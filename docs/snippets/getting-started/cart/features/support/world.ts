import { defineSupport } from "@lotun/vitest-cucumber";

/** Each scenario's World: its cart's lines. */
interface World {
  lines: { product: string; price: number; quantity: number }[];
}

export const support = defineSupport((sb) =>
  sb({
    world: (): World => ({
      lines: [],
    }),
  }),
);

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
