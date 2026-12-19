import { defineSupport } from "@lotun/vitest-cucumber";
import { vi } from "vitest";
import type { Paid } from "../../src/components/payment.ts";

/** Each scenario's World: what the payment form is given to call once it's paid. */
export const support = defineSupport((sb) =>
  sb({
    world: () => ({
      payment: { onPay: vi.fn<(paid: Paid) => void>() },
    }),
  }),
);

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
