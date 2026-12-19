// The root's `Given`, `When`, … typed by what a project registers (`Register`, `../api.ts`): each
// case a TypeScript program of its own (a `Register` in the repo's program would type every file of
// it), its files in a folder of their own, `@lotun/vitest-cucumber` this package's `src/index.ts`.
// And `defineSupport()`'s builder, `createExtension()`'s (a step package, a project's groups),
// against a project adding them (`.extend()`).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test, vi } from "vitest";

// Each case compiles the plugin's whole `src/` (seconds on a busy CI runner, the first one cold).
vi.setConfig({ testTimeout: 30_000 });

const entry = fileURLToPath(new URL("../../index.ts", import.meta.url));
const folders: string[] = [];

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** The type errors of a program of `files` (name → text), each `file(line): TScode`. */
const typeErrors = (files: Record<string, string>) => {
  const folder = mkdtempSync(path.join(tmpdir(), "register-"));
  folders.push(folder);
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(folder, name), text);
  }
  const program = ts.createProgram(
    Object.keys(files).map((name) => path.join(folder, name)),
    {
      strict: true,
      noEmit: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2024,
      allowImportingTsExtensions: true,
      skipLibCheck: true,
      paths: { "@lotun/vitest-cucumber": [entry] },
    },
  );
  return ts.getPreEmitDiagnostics(program).flatMap(({ file, start, code }) => {
    // The program's own files only (TypeScript's names have `/`, Windows' folder `\`: compared as paths).
    const relative = file && path.relative(folder, file.fileName);
    if (
      !file ||
      !relative ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      return [];
    }
    const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
    return [`${path.basename(file.fileName)}(${line + 1}): TS${code}`];
  });
};

const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const support = defineSupport((sb) =>
  sb({
    context: ({ parameters }) => ({
      parameters: parameters as { baseUrl: string },
      db: undefined as string | undefined,
    }),
    // Its context typed by \`context\`'s result.
    world: async (context) => ({ cart: [] as string[], url: context.parameters.baseUrl }),
  }).parameterType("color", { regexp: /red|blue/, transformer: (_world, s) => s as "red" | "blue" }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`;

describe("Register", () => {
  test("the root's functions have the registered support's World, parameter types and run's context", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": support,
        // Never imports world.ts: the program has it.
        "steps.ts": `
import { After, BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("{int} {color} apples", (world, count, color) => {
  world.cart.push(\`\${count.toFixed()} \${color === "red" ? "red" : "blue"}\`);
});
After((world) => {
  world.cart.length = 0;
  world.url.startsWith("http");
});
BeforeAll((context) => {
  context.parameters.baseUrl.startsWith("http");
  context.db = "up";
});
`,
      }),
    ).toEqual([]);
  });

  test("a mistake against the registered types is an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": support,
        "steps.ts": `
import { BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("an apple", (world) => {
  world.basket.push("apple");
});
Given("{color} apples", (_world, color) => {
  const count: number = color;
});
BeforeAll(({ parameters }) => {
  parameters.port.toFixed();
});
`,
      }),
    ).toEqual([
      "steps.ts(5): TS2339",
      "steps.ts(8): TS2322",
      "steps.ts(11): TS2339",
    ]);
  });

  test("nothing registered: the World and the run's context are unknown, the built-in types typed", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("{int} apples", (world, count) => {
  count.toFixed();
  world.cart.push("apple");
});
BeforeAll((context) => {
  context.parameters;
});
`,
      }),
    ).toEqual(["steps.ts(6): TS18046", "steps.ts(9): TS18046"]);
  });

  test("the support's own functions, exported and imported (no `Register`): typed the same", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, BeforeAll } = defineSupport((sb) =>
  sb({ context: () => ({ db: "up" }), world: () => ({ cart: [] as string[] }) })
    .parameterType("item", { regexp: /\\w+/, transformer: (world, text) => ({ text, count: world.cart.length }) }),
);
`,
        "steps.ts": `
import { BeforeAll, Given } from "./support.ts";

Given("an {item}", (world, item) => {
  world.cart.push(item.text);
  item.count.toFixed();
  world.basket;
});
BeforeAll((context) => void context.db.toUpperCase());
`,
      }),
    ).toEqual(["steps.ts(7): TS2339"]);
  });
});

describe("defineSupport's builder", () => {
  test("the makers: `context`'s parameters `unknown`, cast or checked there; the context and World from what each returns; read unchecked or annotated, an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport((sb) =>
  sb({
    context: ({ parameters }) => ({ url: (parameters as { baseUrl: string }).baseUrl }),
    world: (context) => ({ url: context.url }),
  }),
);

Given("an apple", (world) => {
  world.url.startsWith("http");
  world.port;
});
BeforeAll((context) => {
  context.url.startsWith("http");
});
defineSupport((sb) => sb({ context: ({ parameters }) => parameters.baseUrl }));
defineSupport((sb) => sb({ context: ({ parameters }: { parameters: { baseUrl: string } }) => parameters }));
`,
      }),
    ).toEqual([
      "world.ts(13): TS2339",
      "world.ts(18): TS18046",
      "world.ts(19): TS2322",
    ]);
  });

  test("the makers typed by hand, sync or async: checked against each other; a World reading a context there isn't, refused", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

interface Context { url: string }
interface World { url: string; total: number }

const { BeforeAll, Given } = defineSupport((sb) =>
  sb({
    context: async (): Promise<Context> => ({ url: "http://shop" }),
    world: async (context): Promise<World> => ({ url: context.url, total: 0 }),
  }),
);
Given("an apple", (world) => void world.total.toFixed());
BeforeAll((context) => void context.url.startsWith("http"));
const makeWorld = (context: Context): World => ({ url: context.url, total: 0 });
defineSupport((sb) => sb({ context: (): Context => ({ url: "x" }), world: makeWorld }));
// A World's maker short of its type, one reading another context, and one with no context at all.
defineSupport((sb) => sb({ world: (): World => ({ url: "x" }) }));
defineSupport((sb) => sb({ context: () => ({ port: 1 }), world: makeWorld }));
defineSupport((sb) => sb({ world: makeWorld }));
`,
      }),
    ).toEqual([
      "world.ts(18): TS2741",
      "world.ts(19): TS2322",
      "world.ts(20): TS2322",
    ]);
  });

  test("without makers: the World and the context `undefined`; the result the support's functions alone", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const support = defineSupport();
const { BeforeAll, Given } = support;
defineSupport((sb) => sb.parameterType("n", { regexp: /\\d/ })).Given("{n}", (world, n) => {
  const none: undefined = world;
  n.toUpperCase();
});

Given("an apple", (world) => {
  const none: undefined = world;
  world.cart;
});
BeforeAll((context) => {
  const none: undefined = context;
  context.parameters;
});
support.extend;
support.parameterType;
`,
      }),
    ).toEqual([
      "steps.ts(13): TS18048",
      "steps.ts(17): TS18048",
      "steps.ts(19): TS2339",
      "steps.ts(20): TS2339",
    ]);
  });

  test("its order: the makers first or not at all, once; a parameter type's name once, a built-in one's never", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport((sb) => sb({ world: () => 1 }).parameterType("n", { regexp: /\\d/ }).parameterType("m", { regexp: /\\d/ }));
defineSupport((sb) => sb.parameterType("n", { regexp: /\\d/ })({ world: () => 1 }));
defineSupport((sb) => sb({ world: () => 1 })({ world: () => 2 }));
defineSupport((sb) => sb.parameterType("n", { regexp: /\\d/ }).parameterType("n", { regexp: /\\d/ }));
defineSupport((sb) => sb.parameterType("int", { regexp: /\\d/ }));
defineSupport((sb) => sb({ wrld: () => 1 }));
`,
      }),
    ).toEqual([
      "world.ts(5): TS2349",
      "world.ts(6): TS2349",
      "world.ts(7): TS2345",
      "world.ts(8): TS2345",
      "world.ts(9): TS2561",
    ]);
  });
});

const cartPackage = `
import { createExtension } from "@lotun/vitest-cucumber";

export class Cart {
  total = 0;
  add(price: number) {
    this.total += price;
  }
}

export const money = createExtension((eb) =>
  eb<{ cart: Cart }>().parameterType("money", {
    regexp: /\\$\\d+/,
    transformer: (world, text) => world.cart.total + Number(text.slice(1)),
  }),
);

export const cartSteps = createExtension((eb) =>
  eb<{ cart: Cart }>()
    .extend(money)
    .parameterType("sku", { regexp: /[A-Z]{3}-\\d+/ })
    .define(({ Given, Before }) => {
      Before((world) => void world.cart.total.toFixed());
      Given("an item {sku} costing {money}", (world, sku, price) => {
        world.cart.add(price);
        sku.toUpperCase();
      });
    }),
);
`;

describe("an extension", () => {
  test("a step package's: its own types and those it extends, the project's own beside them", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartSteps } from "./cart.ts";

const support = defineSupport((sb) =>
  sb({ world: () => ({ cart: new Cart(), user: "ann" }) })
    .extend(cartSteps)
    .parameterType("color", {
      regexp: /red|blue/,
      transformer: (world, text) => ({ color: text, user: world.user }),
    }),
);

support.Given("{money} in {color} for {sku}", (world, price, color, sku) => {
  price.toFixed();
  color.user.toUpperCase();
  sku.toUpperCase();
  world.user.toUpperCase();
});
`,
      }),
    ).toEqual([]);
  });

  test("added to a support whose World a context makes, sync, async or annotated", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartSteps } from "./cart.ts";

defineSupport((sb) =>
  sb({ context: () => ({ user: "ann" }), world: (context) => ({ cart: new Cart(), user: context.user }) })
    .extend(cartSteps),
);
defineSupport((sb) =>
  sb({
    context: async ({ parameters }) => ({ user: String(parameters) }),
    world: async (context) => ({ cart: new Cart(), user: context.user }),
  }).extend(cartSteps),
);
defineSupport((sb) =>
  sb({ context: () => ({ user: "ann" }), world: (context: { user: string }) => ({ cart: new Cart(), user: context.user }) })
    .extend(cartSteps),
);
`,
      }),
    ).toEqual([]);
  });

  test("a World without what it needs, no World, a name twice, a step's type nobody defines, a transformer reading what its World lacks: errors", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "types.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

export const sizes = createExtension((eb) =>
  eb<{ cart: string[] }>().parameterType("size", { regexp: /S|M|L/, transformer: (world, text) => world.sizes[text] }),
);
export const unknownType = createExtension((eb) =>
  eb.define(({ Given }) => Given("{color} item", (_world, color) => void color.toUpperCase())),
);
`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartSteps, money } from "./cart.ts";

// A World without a cart.
defineSupport((sb) => sb({ world: () => ({ user: "ann" }) }).extend(cartSteps));
// No World at all.
defineSupport((sb) => sb.extend(cartSteps));
// A parameter type of a name the support has already.
defineSupport((sb) => sb({ world: () => ({ cart: new Cart() }) }).extend(cartSteps).parameterType("money", { regexp: /x/ }));
// Extended twice, and its extension again: once, no error.
defineSupport((sb) => sb({ world: () => ({ cart: new Cart() }) }).extend(cartSteps).extend(money).extend(cartSteps));
`,
      }),
    ).toEqual([
      // A transformer reading what its World doesn't have.
      "types.ts(5): TS2339",
      // A step's parameter type no extension of its defines: \`unknown\`.
      "types.ts(8): TS18046",
      "world.ts(6): TS2345",
      "world.ts(8): TS2345",
      "world.ts(10): TS2345",
    ]);
  });

  test("an extension of extensions, three levels and a diamond; its World short of theirs, refused", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "shop.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import { Cart, cartSteps, money } from "./cart.ts";

interface ShopWorld { cart: Cart; paid: number }

export const payments = createExtension((eb) =>
  eb<{ paid: number }>().parameterType("tip", { regexp: /\\d+%/, transformer: (world, text) => world.paid * parseInt(text) }),
);
export const shop = createExtension((eb) =>
  eb<ShopWorld>()
    .extend(cartSteps)
    .extend(payments)
    .define(({ Given }) => Given("{money} and {tip} for {sku}", (world, price, tip, sku) => void [price + tip + world.paid, sku.toUpperCase()])),
);
export const all = createExtension((eb) =>
  eb<ShopWorld>().extend(shop).extend(money).extend(cartSteps)
    .define(({ Then }) => Then("{tip} of {money}", (_world, tip, price) => void (tip + price))),
);
// Its World without what an extension it extends needs.
createExtension((eb) => eb<{ cart: Cart }>().extend(payments));
`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart } from "./cart.ts";
import { all } from "./shop.ts";

defineSupport((sb) => sb({ world: () => ({ cart: new Cart(), paid: 0 }) }).extend(all))
  .Given("{money}, {tip}, {sku}", (_world, price, tip, sku) => void [price + tip, sku.toUpperCase()]);
defineSupport((sb) => sb({ world: () => ({ cart: new Cart() }) }).extend(all));
`,
      }),
    ).toEqual(["shop.ts(21): TS2345", "world.ts(8): TS2345"]);
  });

  test("a project's groups: its types in an extension of their own, each group extending it, its World an interface; no cycle", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
export interface World {
  cart: string[];
}
`,
        "parameterTypes.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import type { World } from "./world.ts";

export const shopTypes = createExtension((eb) =>
  eb<World>().parameterType("item", { regexp: /\\w+/, transformer: (world, text) => \`\${text} of \${String(world.cart.length)}\` }),
);
`,
        "flights.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import { shopTypes } from "./parameterTypes.ts";
import type { World } from "./world.ts";

export const flights = createExtension((eb) =>
  eb<World>()
    .extend(shopTypes)
    .define(({ Given, Before, BeforeAll }) => {
      Before((world) => void world.cart.length);
      Given("an {item}", (world, item) => void world.cart.push(item));
      // An extension's run hooks: the context \`unknown\`.
      BeforeAll((context) => void context.db);
    }),
);
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { flights } from "./flights.ts";
import type { World } from "./world.ts";

export const support = defineSupport((sb) =>
  sb({ world: (): World => ({ cart: [] }) }).extend(flights),
);
support.Given("{item} again", (world, item) => void world.cart.push(item.toUpperCase()));

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
      }),
    ).toEqual(["flights.ts(13): TS18046"]);
  });

  test("an extension calling the root's functions, the support registered and extending it: the registered types, no cycle (the extension's type never reads them)", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "flights.ts": `
import { Before, createExtension, Given } from "@lotun/vitest-cucumber";

export const flights = createExtension((eb) =>
  eb<{ code: number }>().define(() => {
    Given("I fly from {airport}", (world, airport) => {
      airport.toUpperCase();
      world.code.toFixed();
      const wrong: number = airport;
    });
    Before((world) => void world.code.toFixed());
  }),
);
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { flights } from "./flights.ts";

export const support = defineSupport((sb) =>
  sb({ world: () => ({ code: 7 }) }).parameterType("airport", { regexp: /[A-Z]{3}/ }).extend(flights),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
      }),
    ).toEqual(["flights.ts(9): TS2322"]);
  });

  test("its builder: the World as its type argument alone, no value", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

createExtension((eb) => eb<{ cart: string[] }>().define(({ Given }) => Given("x", (world) => void world.cart)));
createExtension((eb) => eb({ world: () => 1 }));
createExtension((eb) => eb.define(({ Given }) => Given("x", (world) => void world.cart)));
`,
      }),
    ).toEqual(["steps.ts(5): TS2554", "steps.ts(6): TS18046"]);
  });
});

describe("hooks and steps", () => {
  test("each hook kind its own parameter, hooks' options `{ tags }` alone, a step's code alone", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { AfterAll, After, AfterStep, Before, BeforeAll, BeforeStep, Given } from "@lotun/vitest-cucumber";

Before((_world, { gherkinDocument, pickle }) => void [gherkinDocument, pickle]);
After((_world, { pickle, result, error }) => void [pickle, result?.status, error]);
BeforeStep((_world, { pickle, pickleStep }) => void [pickle, pickleStep.text]);
AfterStep((_world, { pickleStep, result, error }) => void [pickleStep, result?.status, error]);
Before({ tags: "@smoke" }, () => undefined);
AfterStep({}, () => undefined);
BeforeAll(() => undefined);
AfterAll(() => undefined);
Given("a step", () => undefined);
Before((_world, { result }) => void result);
BeforeStep((_world, { result }) => void result);
After((_world, { testCaseStartedId }) => void testCaseStartedId);
AfterStep((_world, { testStepId }) => void testStepId);
Before("@smoke", () => undefined);
After({ name: "cleanup" }, () => undefined);
BeforeStep({ timeout: 100 }, () => undefined);
BeforeAll({ timeout: 100 }, () => undefined);
Given("a step", { timeout: 100 }, () => undefined);
`,
      }),
    ).toEqual([
      // What another kind gets, and the message-stream ids: none.
      "steps.ts(13): TS2339",
      "steps.ts(14): TS2339",
      "steps.ts(15): TS2339",
      "steps.ts(16): TS2339",
      // Tags as a string, a name, a timeout: no such option.
      "steps.ts(17): TS2559",
      "steps.ts(18): TS2353",
      "steps.ts(19): TS2353",
      "steps.ts(20): TS2554",
      "steps.ts(21): TS2554",
    ]);
  });
});

describe("Status", () => {
  test("an After hook's result's status is one of `Status`'s", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { After, AfterStep, Status } from "@lotun/vitest-cucumber";

After((_world, { result }) => {
  const failed: boolean = result?.status === Status.FAILED;
  const wrong = result?.status === Status.BROKEN;
});
AfterStep((_world, { result }) => {
  const passed: boolean = result?.status === Status.PASSED;
  const unchecked = result.status;
});
`,
      }),
    ).toEqual(["steps.ts(6): TS2339", "steps.ts(10): TS18048"]);
  });
});
