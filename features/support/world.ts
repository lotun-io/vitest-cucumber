// The root features' support: their World (`attach` and `log` stand-ins doing nothing: the plugin's
// API has no attachments yet) and parameter types (a transformer making a class's instance, a
// transformer of several capture groups, a string regexp with options, alternatives without a
// transformer, and a transformer reading its scenario's World), and the steps' functions.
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

export const { Given, When, Then, Before, After, BeforeAll, AfterAll } =
  defineSupport()
    .world(newWorld)
    .extend({
      parameterTypes: {
        point: {
          regexp: /(\d+),(\d+)/,
          transformer: (_world, x, y) => new Point(Number(x), Number(y)),
        },
        color: {
          regexp: "red|green|blue",
          useForSnippets: false,
          preferForRegexpMatch: true,
          transformer: (_world, value) => (value ?? "").toUpperCase(),
        },
        fruit: { regexp: [/apple/, /banana/] },
        scaled: {
          regexp: /\d+/,
          transformer: (world, value) => Number(value) * world.value,
        },
      },
    });
