// A step package: a plain object, what `.extend()` takes, its types alone the package's.
import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";

export const parameterTypes = {
  n: { regexp: /\d+/, transformer: (_world, s) => Number(s) },
} satisfies ParameterTypes<{ count: number }>;

export const steps = {
  parameterTypes,
  steps: ({
    Given,
  }: Support<{
    world: { count: number };
    parameterTypes: typeof parameterTypes;
  }>) => {
    Given("{n} more", (world, n) => {
      world.count += n;
    });
  },
};
