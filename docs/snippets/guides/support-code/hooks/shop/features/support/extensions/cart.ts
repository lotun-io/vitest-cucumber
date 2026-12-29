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

      AfterStep(({ world, step, result }) => {
        if (result?.status === Status.FAILED) {
          console.log(`${step.pickle.text}: ${world.cart.items} items`);
        }
      });

      After(({ scenario, result }) => {
        if (result.status === Status.FAILED) {
          // Every error of the scenario, in order
          for (const error of result.errors) {
            console.log(`${scenario.pickle.name}: ${error.message}`);
          }
        }
      });
    }),
);
