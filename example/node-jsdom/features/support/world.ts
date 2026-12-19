import { userEvent } from "@testing-library/user-event";
import { defineSupport } from "@lotun/vitest-cucumber";
import { vi } from "vitest";
import type { Paid } from "../../src/components/payment.ts";

/**
 * Each scenario's World: a user typing and clicking in jsdom's document (Testing Library's
 * user-event), and what the payment form is given to call once it's paid.
 */
export const support = defineSupport((sb) =>
  sb({
    world: () => ({
      user: userEvent.setup(),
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
