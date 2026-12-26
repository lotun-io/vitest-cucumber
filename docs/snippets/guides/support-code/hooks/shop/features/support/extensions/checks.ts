// What Guides › Support code › Hooks says of `./cart.ts` and `./server.ts`, checked: not quoted.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { cart } from "./cart.ts";
import { server } from "./server.ts";

export const checks = createExtension((eb) =>
  eb
    .extend({ cart, server })
    .context(({ extensions }) => extensions.server)
    .world(({ context, extensions }) => ({ ...extensions.cart, ...context }))
    .define(({ Then }) => {
      Then("the cart has {int} item(s)", ({ world }, items) => {
        expect(world.cart.items).toBe(items);
        expect(world.server?.running).toBe(true);
      });
    }),
);
