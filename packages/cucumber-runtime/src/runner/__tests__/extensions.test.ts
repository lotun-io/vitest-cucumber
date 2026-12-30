// Extensions: each builder's code gets its own objects (an extension's its own World and context,
// the support's the user's); each builder's makers get what it extends by the names it gave
// (`extend(extension, name)`: a World maker each one's World, a context maker each one's run
// object), the code nothing of it. The user's World and context untouched (a class instance too).
// The plugin's convention gives them: a step `({ world, scenario, step }, ...args)`, a hook
// `({ world, scenario })`, a run hook `({ context })`, a transformer `({ world }, ...match)`, the
// support's World maker `({ context, extensions })`; cucumber's `this` still the user's World.
import { describe, expect, test } from "vitest";
import { gherkinOf } from "../../__tests__/gherkinOf.ts";
import { pluginSettings, presetConventions } from "../../__tests__/presets.ts";
import type { CurrentDefinition } from "../../types/around.ts";
import type { ExtensionObjects, SupportCall } from "../../types/supportCode.ts";
import { createRuntime } from "../runner.ts";

const at = (line: number) => ({ uri: "features/support.ts", line, column: 1 });
/** A call on `builder` (none: the support's own), the plugin's convention. */
const on =
  (builder: object | undefined) =>
  (method: string, line: number, ...args: unknown[]): SupportCall => ({
    method,
    args,
    location: at(line),
    convention: "@lotun/vitest-cucumber",
    ...(builder && { builder }),
  });
const support = on(undefined);
const cucumber = (
  method: string,
  line: number,
  ...args: unknown[]
): SupportCall => ({
  method,
  args,
  location: at(line),
  convention: "@cucumber/cucumber",
});
/** What a maker is given in the plugin's convention. */
interface Given {
  extensions: ExtensionObjects;
  signal: AbortSignal;
}
const world = (
  builder: object | undefined,
  line: number,
  make: (given: Given & { context: unknown }) => unknown,
) => on(builder)("makeWorld", line, make);
const context = (
  builder: object | undefined,
  line: number,
  make: (given: Given & { parameters: unknown }) => unknown,
) => on(builder)("makeContext", line, make);
/** `builder` extending `extension` as `name`. */
const extend = (
  builder: object | undefined,
  line: number,
  extension: object,
  name: string,
) => on(builder)("extend", line, extension, name);

const runtimeOf = (calls: SupportCall[], dryRun = false) =>
  createRuntime({
    calls,
    conventions: presetConventions(),
    settings: pluginSettings(),
    options: { dryRun, worldParameters: { baseUrl: "http://shop" } },
  });

const feature = gherkinOf(
  `Feature: shop
  Scenario: one
    Given I fetch "/cart"
    Then the project sees it
  Scenario: two
    Then the project sees it
`,
  "features/shop.feature",
);
const [one, two] = feature.pickles as [
  (typeof feature.pickles)[0],
  (typeof feature.pickles)[0],
];

// The extensions: plain objects, their identity the key.
const http = {};
const storybook = {};
const cartSteps = {};

class Http {
  #calls = 0;
  response: string | undefined;
  readonly baseUrl: string;
  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }
  fetch(path: string) {
    this.#calls += 1;
    this.response = `${this.baseUrl}${path}`;
  }
  get calls() {
    return this.#calls;
  }
}
class ShopWorld {
  #items: string[] = [];
  readonly story: string;
  readonly cart: { http: Http } | undefined;
  constructor(story: string, cart?: { http: Http }) {
    this.story = story;
    this.cart = cart;
  }
  add(item: string) {
    this.#items.push(item);
  }
  get size() {
    return this.#items.length;
  }
}
interface StepData {
  step: {
    dataTable: { raw(): string[][] } | undefined;
    docString: { content: string; mediaType: string | undefined } | undefined;
  };
}
interface Parameter<W> {
  world: W;
}
interface RunParameter<C> {
  context: C;
}

/**
 * http, storybook, cartSteps (naming http `http`), the support naming storybook `storybook` and
 * cartSteps `cart`.
 */
const shopCalls = (seen: unknown[]): SupportCall[] => [
  context(http, 1, ({ parameters }) => ({
    baseUrl: (parameters as { baseUrl: string }).baseUrl,
  })),
  world(
    http,
    2,
    ({ context }) => new Http((context as { baseUrl: string }).baseUrl),
  ),
  on(http)(
    "Given",
    3,
    "I fetch {string}",
    ({ world }: Parameter<Http>, path: string) => {
      world.fetch(path);
    },
  ),
  on(http)("BeforeAll", 4, ({ context }: RunParameter<{ baseUrl: string }>) => {
    seen.push(["http's BeforeAll", context]);
  }),
  world(storybook, 5, () => ({ story: "cart--empty" })),
  extend(cartSteps, 6, http, "http"),
  world(cartSteps, 7, ({ extensions }) => ({
    items: [] as string[],
    http: extensions.http as Http,
  })),
  extend(undefined, 8, storybook, "storybook"),
  extend(undefined, 9, cartSteps, "cart"),
  support("makeContext", 10, () => ({ admin: "ann" })),
  support(
    "makeWorld",
    11,
    ({ extensions }: { extensions: ExtensionObjects }) =>
      new ShopWorld(
        (extensions.storybook as { story: string }).story,
        extensions.cart as { http: Http },
      ),
  ),
  support("BeforeAll", 12, ({ context }: RunParameter<{ admin: string }>) => {
    seen.push(["the support's BeforeAll", context]);
  }),
  on(cartSteps)(
    "After",
    13,
    ({ world }: Parameter<{ items: string[]; http: Http }>) => {
      seen.push(["cartSteps's After", world.items, world.http instanceof Http]);
    },
  ),
  support(
    "Then",
    14,
    "the project sees it",
    ({ world }: Parameter<ShopWorld>) => {
      const http = world.cart?.http;
      seen.push([
        "the support's step",
        world instanceof ShopWorld,
        Object.keys(world),
        world.story,
        world.size,
        http instanceof Http,
        http?.response,
        http?.calls,
      ]);
    },
  ),
];

/** The message of the first failed step of `calls`' scenario two (else its crash). */
const failureOf = async (calls: SupportCall[]) => {
  const run = await runtimeOf(calls).runScenario({
    gherkinDocument: feature.document,
    pickle: two,
  });
  const failed = run.query
    .results()
    .find(({ result }) => result.status === "FAILED");
  return (
    failed?.result.message ?? run.query.testRunFinished()?.exception?.message
  );
};

describe("extensions", () => {
  test("each builder's code its own objects; its makers what it extends by its names; the user's World a class instance untouched; a scenario's fresh", async () => {
    const seen: unknown[] = [];
    const runtime = runtimeOf(shopCalls(seen));
    expect((await runtime.beforeAll()).success).toBe(true);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: one,
        })
      ).success,
    ).toBe(true);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: two,
        })
      ).success,
    ).toBe(true);
    expect(seen).toEqual([
      ["http's BeforeAll", { baseUrl: "http://shop" }],
      ["the support's BeforeAll", { admin: "ann" }],
      // Scenario one: http's step fetched on http's own World, which cartSteps' World holds.
      [
        "the support's step",
        true,
        ["story", "cart"],
        "cart--empty",
        0,
        true,
        "http://shop/cart",
        1,
      ],
      ["cartSteps's After", [], true],
      // Scenario two: fresh.
      [
        "the support's step",
        true,
        ["story", "cart"],
        "cart--empty",
        0,
        true,
        undefined,
        0,
      ],
      ["cartSteps's After", [], true],
    ]);
  });

  test("a transformer gets its own builder's World; cucumber's step its `this` the user's World", async () => {
    const seen: unknown[] = [];
    const runtime = runtimeOf([
      world(http, 1, () => new Http("http://shop")),
      on(http)("defineParameterType", 2, {
        name: "path",
        regexp: /"([^"]*)"/,
        transformer: (first: Parameter<Http>, path: string) => {
          seen.push(Object.keys(first));
          return `${first.world.baseUrl}${path}`;
        },
      }),
      extend(undefined, 3, http, "http"),
      support("makeWorld", 4, () => new ShopWorld("cart--empty")),
      support(
        "Given",
        5,
        "I fetch {path}",
        ({ world }: Parameter<ShopWorld>, url: string) => {
          seen.push([world.story, url]);
        },
      ),
      cucumber("Then", 6, "the project sees it", function (this: ShopWorld) {
        seen.push([this instanceof ShopWorld, this.story]);
      }),
    ]);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: one,
        })
      ).success,
    ).toBe(true);
    expect(seen).toEqual([
      ["world", "signal"],
      ["cart--empty", "http://shop/cart"],
      [true, "cart--empty"],
    ]);
  });

  test("a parameter type reached through another extension: the support's step uses it, its transformer given its own builder's World", async () => {
    const seen: unknown[] = [];
    const shopTypes = {};
    const runtime = runtimeOf([
      // shopTypes defines {item}, its transformer reading its own World; cartSteps extends it.
      world(shopTypes, 1, () => ({ prices: { apple: 2 } })),
      on(shopTypes)("defineParameterType", 2, {
        name: "item",
        regexp: /apple|pear/,
        transformer: (
          { world }: Parameter<{ prices: Record<string, number> }>,
          name: string,
        ) => ({
          name,
          price: world.prices[name],
        }),
      }),
      extend(cartSteps, 3, shopTypes, "shopTypes"),
      // The support extends cartSteps alone, and uses {item} in a step of its own.
      extend(undefined, 4, cartSteps, "cartSteps"),
      support("makeWorld", 5, () => new ShopWorld("cart--empty")),
      support(
        "Given",
        6,
        "I fetch {item}",
        ({ world }: Parameter<ShopWorld>, item: unknown) => {
          seen.push([world.story, item]);
        },
      ),
    ]);
    const items = gherkinOf(
      `Feature: items
  Scenario: an item
    Given I fetch apple
`,
      "features/items.feature",
    );
    const [pickle] = items.pickles as [(typeof items.pickles)[0]];
    expect(
      (await runtime.runScenario({ gherkinDocument: items.document, pickle }))
        .success,
    ).toBe(true);
    expect(seen).toEqual([["cart--empty", { name: "apple", price: 2 }]]);
  });

  test("an extension extended at several levels, by other names: one context a run, one World a scenario, the same objects to every builder's makers", async () => {
    const made: string[] = [];
    const seen: unknown[] = [];
    const shop = {};
    const shopTypes = {};
    /** A builder's World and context: what it extends as `name`. */
    const holding = (builder: object, line: number, name: string) => [
      context(builder, line, ({ extensions }) => ({ shop: extensions[name] })),
      world(builder, line, ({ extensions }) => ({ shop: extensions[name] })),
    ];
    const runtime = runtimeOf([
      // shop's makers recorded once, however many builders extend it.
      context(shop, 1, () => {
        made.push("shop's context");
        return { catalog: ["apple"] };
      }),
      world(shop, 2, () => {
        made.push("shop's World");
        return { cart: [] };
      }),
      // shop reached three times: by shopTypes, by cartSteps, by the support, each its own name.
      extend(shopTypes, 3, shop, "shop"),
      ...holding(shopTypes, 4, "shop"),
      extend(cartSteps, 5, shop, "store"),
      extend(cartSteps, 6, shopTypes, "types"),
      ...holding(cartSteps, 7, "store"),
      extend(undefined, 8, shop, "shop"),
      extend(undefined, 9, cartSteps, "cartSteps"),
      support(
        "makeContext",
        10,
        ({ extensions }: { extensions: ExtensionObjects }) => ({
          shop: extensions.shop,
        }),
      ),
      support(
        "makeWorld",
        11,
        ({ extensions }: { extensions: ExtensionObjects }) => ({
          shop: extensions.shop,
        }),
      ),
      ...[shopTypes, cartSteps].map((builder, index) =>
        on(builder)("After", 12 + index, ({ world }: Parameter<object>) => {
          seen.push(world);
        }),
      ),
      on(shopTypes)("BeforeAll", 14, ({ context }: RunParameter<object>) => {
        seen.push(context);
      }),
      on(cartSteps)("BeforeAll", 15, ({ context }: RunParameter<object>) => {
        seen.push(context);
      }),
      support("BeforeAll", 16, ({ context }: RunParameter<object>) => {
        seen.push(context);
      }),
      support(
        "Given",
        17,
        "I fetch {string}",
        ({ world }: Parameter<{ shop: { cart: string[] } }>, path: string) => {
          world.shop.cart.push(path);
        },
      ),
      support(
        "Then",
        18,
        "the project sees it",
        ({ world }: Parameter<object>) => {
          seen.push(world);
        },
      ),
    ]);
    expect((await runtime.beforeAll()).success).toBe(true);
    const contexts = seen.splice(0) as { shop: object }[];
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: one,
        })
      ).success,
    ).toBe(true);
    const first = seen.splice(0) as { shop: object }[];
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: two,
        })
      ).success,
    ).toBe(true);
    const second = seen.splice(0) as { shop: object }[];
    expect(made).toEqual(["shop's context", "shop's World", "shop's World"]);
    // Every builder holds the run's one context of shop, and in each scenario its one World.
    expect(contexts).toHaveLength(3);
    expect(new Set(contexts.map(({ shop }) => shop))).toEqual(
      new Set([{ catalog: ["apple"] }]),
    );
    expect(first).toHaveLength(3);
    expect(new Set(first.map(({ shop }) => shop)).size).toBe(1);
    expect(new Set(second.map(({ shop }) => shop)).size).toBe(1);
    expect(first[0]?.shop).not.toBe(second[0]?.shop);
    expect(first[0]?.shop).toEqual({ cart: ["/cart"] });
  });

  test("a step's data in its first object's `step`, with its `world`, no `extensions`; cucumber's step its data last", async () => {
    const seen: unknown[] = [];
    const notes = {};
    const runtime = runtimeOf([
      world(notes, 1, () => ({ notes: [] as string[] })),
      on(notes)(
        "Given",
        2,
        "a note of {int}",
        (
          first: Parameter<{ notes: string[] }> & StepData,
          count: number,
          ...rest: unknown[]
        ) => {
          seen.push([
            "extension",
            Object.keys(first),
            first.world.notes,
            first.step.docString,
            first.step.dataTable,
            count,
            rest,
          ]);
        },
      ),
      extend(undefined, 3, notes, "notes"),
      support("makeWorld", 4, () => new ShopWorld("cart--empty")),
      support(
        "Then",
        5,
        "the prices are",
        (first: Parameter<ShopWorld> & StepData, ...rest: unknown[]) => {
          seen.push([
            "support",
            first.world.story,
            first.step.dataTable?.raw(),
            first.step.docString,
            rest,
          ]);
        },
      ),
      cucumber(
        "Then",
        6,
        "cucumber reads them",
        function (this: ShopWorld, table: unknown) {
          seen.push([
            "cucumber",
            this.story,
            (table as { raw(): string[][] }).raw(),
          ]);
        },
      ),
    ]);
    const data = gherkinOf(
      `Feature: data
  Scenario: data
    Given a note of 2
      """text/plain
      Hello
      """
    Then the prices are
      | apple | 2 |
    And cucumber reads them
      | pear | 3 |
`,
      "features/data.feature",
    );
    const [pickle] = data.pickles as [(typeof data.pickles)[0]];
    expect(
      (await runtime.runScenario({ gherkinDocument: data.document, pickle }))
        .success,
    ).toBe(true);
    expect(seen).toEqual([
      [
        "extension",
        ["world", "scenario", "step", "signal"],
        [],
        { content: "Hello", mediaType: "text/plain" },
        undefined,
        2,
        [],
      ],
      ["support", "cart--empty", [["apple", "2"]], undefined, []],
      ["cucumber", "cart--empty", [["pear", "3"]]],
    ]);
  });

  test("a hook's one object: its `world`, its scenario, a step hook's step, and the outcome of what's over, no `extensions`; a run hook's its `context`; each its `signal`; cucumber's hook its parameter after `this`", async () => {
    const seen: unknown[] = [];
    const audit = {};
    const hook =
      (kind: string) =>
      (
        { world, ...given }: Parameter<unknown> & Record<string, object>,
        ...rest: unknown[]
      ) => {
        const { scenario, step } = given;
        expect(scenario && Object.keys(scenario)).toEqual([
          "pickle",
          "gherkinDocument",
          "skip",
          "pending",
        ]);
        expect(step && Object.keys(step)).toEqual(
          step && ["pickle", "dataTable", "docString"],
        );
        seen.push([kind, world, Object.keys(given), rest]);
      };
    const runtime = runtimeOf([
      world(audit, 1, () => ({ audit: true })),
      on(audit)("Before", 2, hook("Before")),
      on(audit)("BeforeStep", 3, hook("BeforeStep")),
      on(audit)("BeforeAll", 4, (first: object) => {
        seen.push(["BeforeAll", Object.keys(first)]);
      }),
      extend(undefined, 5, audit, "audit"),
      support("makeWorld", 6, () => ({ shop: true })),
      support("AfterStep", 7, hook("AfterStep")),
      support("After", 8, hook("After")),
      support("AfterAll", 9, (first: object) => {
        seen.push(["AfterAll", Object.keys(first)]);
      }),
      support("Then", 10, "the project sees it", () => undefined),
      cucumber(
        "After",
        11,
        function (
          this: unknown,
          parameter: { pickle: { name: string } },
          ...rest: unknown[]
        ) {
          seen.push(["cucumber's After", this, parameter.pickle.name, rest]);
        },
      ),
    ]);
    expect((await runtime.beforeAll()).success).toBe(true);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: two,
        })
      ).success,
    ).toBe(true);
    expect((await runtime.afterAll()).success).toBe(true);
    expect(seen).toEqual([
      ["BeforeAll", ["context", "signal"]],
      ["Before", { audit: true }, ["scenario", "signal"], []],
      ["BeforeStep", { audit: true }, ["scenario", "step", "signal"], []],
      [
        "AfterStep",
        { shop: true },
        ["scenario", "step", "result", "signal"],
        [],
      ],
      // After hooks in reverse: cucumber's (the last) first, its callback last, as cucumber's.
      ["cucumber's After", { shop: true }, "two", [expect.any(Function)]],
      ["After", { shop: true }, ["scenario", "result", "signal"], []],
      ["AfterAll", ["context", "signal"]],
    ]);
  });

  test("extensions alone, no World maker: the support's World `undefined`, an extension's its own", async () => {
    const seen: unknown[] = [];
    const runtime = runtimeOf([
      world(storybook, 1, () => ({ story: "cart--empty" })),
      on(storybook)("After", 2, ({ world }: Parameter<unknown>) => {
        seen.push(["storybook's After", world]);
      }),
      extend(undefined, 3, storybook, "storybook"),
      support(
        "Then",
        4,
        "the project sees it",
        ({ world }: Parameter<unknown>) => {
          seen.push(["the support's", world]);
        },
      ),
    ]);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: two,
        })
      ).success,
    ).toBe(true);
    expect(seen).toEqual([
      ["the support's", undefined],
      ["storybook's After", { story: "cart--empty" }],
    ]);
  });

  test("what a maker gets: its builder's names alone, in their order, `undefined` for one without that maker, one extension under two names the same object", async () => {
    const seen: unknown[] = [];
    const runtime = runtimeOf([
      world(http, 1, () => new Http("http://shop")),
      // cartSteps names http: the support's makers never see that name.
      extend(cartSteps, 2, http, "http"),
      context(storybook, 3, () => ({ story: "cart--empty" })),
      extend(undefined, 4, storybook, "storybook"),
      extend(undefined, 5, cartSteps, "cart"),
      extend(undefined, 6, storybook, "sb"),
      support(
        "makeContext",
        7,
        ({ extensions }: { extensions: ExtensionObjects }) => {
          seen.push(["context", { ...extensions }]);
          return {};
        },
      ),
      support(
        "makeWorld",
        8,
        ({ extensions }: { extensions: ExtensionObjects }) => {
          seen.push(["world", Object.keys(extensions), { ...extensions }]);
          return {};
        },
      ),
      support("Then", 9, "the project sees it", () => undefined),
    ]);
    expect(
      (
        await runtime.runScenario({
          gherkinDocument: feature.document,
          pickle: two,
        })
      ).success,
    ).toBe(true);
    const story = { story: "cart--empty" };
    expect(seen).toEqual([
      // The context's maker: each one's run object (cartSteps has none).
      ["context", { storybook: story, cart: undefined, sb: story }],
      // The World's maker: each one's World (storybook has none, cartSteps none of its own).
      [
        "world",
        ["storybook", "cart", "sb"],
        { storybook: undefined, cart: undefined, sb: undefined },
      ],
    ]);
    const [[, made]] = seen as [[string, ExtensionObjects]];
    expect(made.storybook).toBe(made.sb);
  });

  test("an extension's maker that throws: its World's the scenario's crash, its context's the run hooks' failure, or the scenario's where none ran", async () => {
    expect(
      await failureOf([
        world(storybook, 1, () => {
          throw new Error("no browser");
        }),
      ]),
    ).toBe("no browser");
    const run = await runtimeOf([
      context(http, 1, () => {
        throw new Error("no server");
      }),
      support("BeforeAll", 2, () => undefined),
    ]).beforeAll();
    expect(run.success).toBe(false);
    expect(run.query.testRunFinished()?.exception?.message).toBe("no server");
    // The first run makes the context, whether anything reads it: a scenario without a World too.
    const failing = context(http, 1, () => {
      throw new Error("no server");
    });
    const step = support("Then", 3, "the project sees it", () => undefined);
    for (const calls of [
      [failing, step],
      [failing, world(http, 2, () => ({})), step],
    ]) {
      expect(await failureOf(calls)).toBe("no server");
    }
    const made: string[] = [];
    const runtime = runtimeOf([
      context(http, 1, () => void made.push("context")),
      support("Then", 3, "the project sees it", () => void made.push("step")),
      support("AfterAll", 4, () => void made.push("AfterAll")),
    ]);
    await runtime.runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    await runtime.runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    await runtime.afterAll();
    expect(made).toEqual(["context", "step", "step", "AfterAll"]);
  });

  test("each maker is told to the host as itself: its kind, its call's place", async () => {
    const started: CurrentDefinition[] = [];
    await runtimeOf([
      context(http, 11, () => ({})),
      world(storybook, 12, () => ({})),
    ]).runScenario({
      gherkinDocument: feature.document,
      pickle: two,
      beforeDefinitionStart: ({ definition }) => {
        started.push(definition);
      },
    });
    expect(started).toEqual([
      {
        kind: "Context",
        sourceReference: { uri: "features/support.ts", location: { line: 11 } },
      },
      {
        kind: "World",
        sourceReference: { uri: "features/support.ts", location: { line: 12 } },
      },
    ]);
  });

  /**
   * http, storybook and the support, each with a maker of `kind` (storybook's failing) and with the
   * hooks that clean up, and set up, what it makes; cartSteps with hooks alone.
   */
  const failingMaker = (kind: "World" | "Context", ran: string[]) => {
    const [before, after] =
      kind === "World"
        ? (["Before", "After"] as const)
        : (["BeforeAll", "AfterAll"] as const);
    const make = kind === "World" ? world : context;
    const hooks = (
      builder: object | undefined,
      line: number,
      name: string,
    ): SupportCall[] =>
      [before, after].map((method, index) =>
        on(builder)(method, line + index, (own: Record<string, unknown>) => {
          ran.push(
            `${name} ${method} ${JSON.stringify(own[kind.toLowerCase()])}`,
          );
        }),
      );
    return [
      make(http, 1, () => ({ made: "http" })),
      ...hooks(http, 2, "http"),
      make(storybook, 4, () => {
        throw new Error("no browser");
      }),
      ...hooks(storybook, 5, "storybook"),
      ...hooks(cartSteps, 7, "cart"),
      extend(undefined, 9, http, "http"),
      extend(undefined, 10, storybook, "storybook"),
      extend(undefined, 11, cartSteps, "cart"),
      support(`make${kind}`, 12, () => {
        ran.push(`never: the support's ${kind}`);
        return {};
      }),
      ...hooks(undefined, 13, "support"),
      support("Then", 15, "the project sees it", () => {
        ran.push("never: the step");
      }),
    ];
  };

  test("a World's maker that fails: the later makers, the Before hooks and the steps don't run; the After hooks of what was made do, and of a builder without a maker", async () => {
    const ran: string[] = [];
    const run = await runtimeOf(failingMaker("World", ran)).runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    expect(run.success).toBe(false);
    expect(ran).toEqual(["cart After undefined", 'http After {"made":"http"}']);
    expect(run.query.testRunFailures().map(({ value }) => value)).toEqual([
      new Error("no browser"),
    ]);
    expect(run.query.testRunFinished()?.exception?.message).toBe("no browser");
    // The scenario started and ended: its hooks and steps, what didn't run `SKIPPED`.
    expect(run.query.results().map(({ result }) => result.status)).toEqual([
      ...Array.from({ length: 4 }, () => "SKIPPED"),
      "SKIPPED",
      // The After hooks in reverse: the support's, cart's, storybook's, http's.
      "SKIPPED",
      "PASSED",
      "SKIPPED",
      "PASSED",
    ]);
  });

  test("a context's maker that fails: no BeforeAll hook, no scenario; the AfterAll hooks of what was made, and of a builder without a maker", async () => {
    const ran: string[] = [];
    const runtime = runtimeOf(failingMaker("Context", ran));
    const beforeAll = await runtime.beforeAll();
    expect(beforeAll.success).toBe(false);
    expect(beforeAll.query.testRunFailures().map(({ value }) => value)).toEqual(
      [new Error("no browser")],
    );
    expect(
      beforeAll.query.results().map(({ result }) => result.status),
    ).toEqual(Array.from({ length: 4 }, () => "SKIPPED"));
    const scenario = await runtime.runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    expect(scenario.success).toBe(false);
    expect(ran).toEqual([]);
    expect((await runtime.afterAll()).success).toBe(true);
    expect(ran).toEqual([
      "cart AfterAll undefined",
      'http AfterAll {"made":"http"}',
    ]);
  });

  test("a dry run makes nothing", async () => {
    const seen: unknown[] = [];
    const runtime = runtimeOf(
      [
        context(http, 1, () => void seen.push("context")),
        world(storybook, 2, () => void seen.push("world")),
      ],
      true,
    );
    await runtime.beforeAll();
    await runtime.runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    expect(seen).toEqual([]);
  });

  test("one World's and one context's maker per builder: a second, the project's or an extension's, refused; each builder its own", () => {
    for (const [method, make] of [
      ["makeWorld", world],
      ["makeContext", context],
    ] as const) {
      for (const builder of [undefined, http]) {
        expect(() =>
          runtimeOf([
            make(builder, 1, () => ({})),
            make(builder, 2, () => ({})),
          ]),
        ).toThrow(
          `${method} can't be called twice for one builder, call it once`,
        );
      }
      expect(() =>
        runtimeOf([
          make(undefined, 1, () => ({})),
          make(http, 2, () => ({})),
          make(storybook, 3, () => ({})),
        ]),
      ).not.toThrow();
    }
  });

  test("the project's makers run last, wherever their calls are", async () => {
    const made: string[] = [];
    const runtime = runtimeOf([
      world(undefined, 1, () => void made.push("project World")),
      context(undefined, 2, () => void made.push("project context")),
      context(http, 3, () => void made.push("http context")),
      world(http, 4, () => void made.push("http World")),
    ]);
    await runtime.runScenario({
      gherkinDocument: feature.document,
      pickle: two,
    });
    expect(made).toEqual([
      "http context",
      "project context",
      "http World",
      "project World",
    ]);
  });

  test("the calls checked as the support code is built", () => {
    expect(() => runtimeOf([on(http)("makeContext", 1, {})])).toThrow(
      "makeContext's second argument should be its maker (a function)",
    );
    // An extension's maker is read by its call's convention, as the project's.
    expect(() =>
      runtimeOf([{ ...cucumber("makeWorld", 1, () => ({})), builder: http }]),
    ).toThrow("makeWorld isn't supported");
    expect(() => runtimeOf([support("extend", 1, "http", "http")])).toThrow(
      "extend's first argument should be its extension (an object)",
    );
    expect(() => runtimeOf([support("extend", 1, http)])).toThrow(
      "extend's second argument should be the extension's name (a string)",
    );
    // A name twice in one builder, whatever the extensions; in two builders, each its own.
    expect(() =>
      runtimeOf([
        extend(undefined, 1, http, "shop"),
        extend(undefined, 2, storybook, "shop"),
      ]),
    ).toThrow(
      `extend's name "shop" is this builder's already, give each extension its own name`,
    );
    expect(() =>
      runtimeOf([
        extend(cartSteps, 1, http, "shop"),
        extend(undefined, 2, storybook, "shop"),
      ]),
    ).not.toThrow();
  });
});
