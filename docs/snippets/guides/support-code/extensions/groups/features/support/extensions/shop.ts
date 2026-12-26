import { createExtension } from "@lotun/vitest-cucumber";
import { createCart } from "../../../src/cart.ts";

export const shop = createExtension((eb) =>
  eb
    .world(() => ({ cart: createCart(), currency: "USD" }))
    .parameterType(
      "money",
      { regexp: /\$\d+(?:\.\d{2})?/ },
      ({ world }, text) => ({
        amount: Number(text.slice(1)),
        currency: world.currency,
      }),
    ),
);
