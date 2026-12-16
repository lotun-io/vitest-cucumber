// A project's `defineSupport()` chain exported (`#cucumber`): the chain, a stage of it, the
// functions taken from it, each inferred, never typed by hand.
import { defineSupport } from "@lotun/vitest-cucumber";

export class World {
  count = 0;
}

export const start = defineSupport();
export const withContext = defineSupport().context(() => ({ started: 1 }));
export const support = defineSupport()
  .context(() => ({ started: 1 }))
  .world(() => new World())
  .extend({
    parameterTypes: {
      n: { regexp: /\d+/, transformer: (_world, s) => Number(s) },
    },
  });
export const {
  Given,
  When,
  Then,
  Before,
  After,
  BeforeStep,
  AfterStep,
  BeforeAll,
  AfterAll,
} = support;
