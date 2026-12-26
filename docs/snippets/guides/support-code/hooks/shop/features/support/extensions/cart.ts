import { createExtension, Status } from "@lotun/vitest-cucumber";
import { createCart } from "../../../src/cart.ts";

export const cart = createExtension((eb) =>
  eb
    .world(() => ({ cart: createCart() }))
    .define(({ Before, AfterStep, After }) => {
      // Only for scenarios tagged @gift but not @slow: a Vitest tag expression
      Before({ tags: "@gift && !@slow" }, ({ world }) => {
        world.cart.add("Gift card", 1);
      });

      AfterStep(({ world, pickleStep, result }) => {
        if (result?.status === Status.FAILED) {
          console.log(`${pickleStep.text}: ${world.cart.items} items`);
        }
      });

      After(({ pickle, error }) => {
        // What the scenario's last step threw, if it failed
        if (error) {
          console.log(`${pickle.name} failed`, error);
        }
      });
    }),
);
