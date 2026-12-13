import { defineSupport } from "@lotun/vitest-cucumber";

type Line = { product: string; price: number; quantity: number };

/** Each scenario's World: its cart's lines. */
export const support = defineSupport({
  world: () => ({ lines: [] as Line[] }),
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
