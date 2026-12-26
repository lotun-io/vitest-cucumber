import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

/** Each scenario's World: the card it paid with. */
interface World {
  card?: { brand: string; last4: string };
}

export const payment = createExtension((eb) =>
  eb
    .world((): World => ({}))
    .parameterType(
      "card",
      { regexp: /(Visa|Mastercard) (\d{4})/ },
      (_, brand, last4) => ({ brand, last4 }),
    )
    .define(({ When, Then }) => {
      When("I pay with {card}", ({ world }, card) => {
        world.card = card;
      });

      Then("it's paid with {card}", ({ world }, card) => {
        expect(world.card).toEqual(card);
      });
    }),
);
