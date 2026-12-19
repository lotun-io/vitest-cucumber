// The root features' support: their World (`attach` and `log` stand-ins doing nothing: the plugin's
// API has no attachments yet) and parameter types (a transformer making a class's instance, a
// transformer of several capture groups, a string regexp with options, alternatives without a
// transformer, and a transformer reading its scenario's World), registered (`Register`): the step
// files call the root's functions, typed by it. The repository's one `Register` (the root's
// program has `src/`, `e2e/` and `features/`: no other file there types steps by it).
import { defineSupport } from "@lotun/vitest-cucumber";

export interface TestWorld {
  value: number;
  object: unknown;
  attach(data: string, mediaType?: string): Promise<void>;
  log(text: string): void;
}

/** A scenario's World. */
const newWorld = (): TestWorld => ({
  value: 0,
  object: {},
  attach: () => Promise.resolve(),
  log: () => undefined,
});

export class Point {
  x: number;
  y: number;
  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }
}

export const support = defineSupport((sb) =>
  sb({ world: newWorld })
    .parameterType("point", {
      regexp: /(\d+),(\d+)/,
      transformer: (_world, x, y) => new Point(Number(x), Number(y)),
    })
    .parameterType("color", {
      regexp: "red|green|blue",
      useForSnippets: false,
      preferForRegexpMatch: true,
      transformer: (_world, value) => (value ?? "").toUpperCase(),
    })
    .parameterType("fruit", { regexp: [/apple/, /banana/] })
    .parameterType("scaled", {
      regexp: /\d+/,
      transformer: (world, value) => Number(value) * world.value,
    }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
