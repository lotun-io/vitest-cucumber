// The root's `Given`, `When`, … typed by what a project registers (`Register`, `../api.ts`): each
// case a TypeScript program of its own (a `Register` in the repo's program would type every file of
// it), its files in a folder of their own, `@lotun/vitest-cucumber` this package's `src/index.ts`.
// And `defineSupport()`'s builder, `createExtension()`'s (a step package, a project's groups),
// against a project adding them by name (`.extend({ name: extension })`, read by its makers alone).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test, vi } from "vitest";

// The first case reads TypeScript's libraries and the plugin's `src/` (seconds on a busy CI runner).
vi.setConfig({ testTimeout: 30_000 });

const entry = fileURLToPath(new URL("../../index.ts", import.meta.url));
const folders: string[] = [];

/** TypeScript's host, each file outside the cases' folders read once for every case. */
const host = ts.createCompilerHost({});
const readSourceFile = host.getSourceFile.bind(host);
const sharedFiles = new Map<string, ts.SourceFile | undefined>();
host.getSourceFile = (name, ...rest) => {
  if (folders.some((folder) => isIn(folder, name))) {
    return readSourceFile(name, ...rest);
  }
  if (!sharedFiles.has(name)) {
    sharedFiles.set(name, readSourceFile(name, ...rest));
  }
  return sharedFiles.get(name);
};

/** Whether `file` is in `folder` (TypeScript's names have `/`, Windows' folder `\`: compared as paths). */
const isIn = (folder: string, file: string) => {
  const relative = path.relative(folder, file);
  return (
    relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
  );
};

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
    host,
  );
  // The case's own files checked, not the plugin's (`lint:tsc`'s).
  return program
    .getSourceFiles()
    .filter(({ fileName }) => isIn(folder, fileName))
    .flatMap((file) =>
      ts.getPreEmitDiagnostics(program, file).map(({ start, code }) => {
        const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
        return `${path.basename(file.fileName)}(${line + 1}): TS${code}`;
      }),
    );
};

const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const support = defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({
      parameters: parameters as { baseUrl: string },
      db: undefined as string | undefined,
    }))
    // Its context typed by \`.context()\`'s result.
    .world(async ({ context }) => ({ cart: [] as string[], url: context.parameters.baseUrl }))
    .parameterType("color", { regexp: /red|blue/ }, (_, s) => s as "red" | "blue"),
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
        "support.ts": support,
        // Never imports support.ts: the program has it.
        "steps.ts": `
import { After, BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("{int} {color} apples", ({ world }, count, color) => {
  world.cart.push(\`\${count.toFixed()} \${color === "red" ? "red" : "blue"}\`);
});
After(({ world }) => {
  world.cart.length = 0;
  world.url.startsWith("http");
});
BeforeAll(({ context }) => {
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
        "support.ts": support,
        "steps.ts": `
import { BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("an apple", ({ world }) => {
  world.basket.push("apple");
});
Given("{color} apples", (_, color) => {
  const count: number = color;
});
BeforeAll(({ context: { parameters } }) => {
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

Given("{int} apples", ({ world }, count) => {
  count.toFixed();
  world.cart.push("apple");
});
BeforeAll(({ context }) => {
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
  sb
    .context(() => ({ db: "up" }))
    .world(() => ({ cart: [] as string[] }))
    .parameterType("item", { regexp: /\\w+/ }, ({ world }, text) => ({ text, count: world.cart.length })),
);
`,
        "steps.ts": `
import { BeforeAll, Given } from "./support.ts";

Given("an {item}", ({ world }, item) => {
  world.cart.push(item.text);
  item.count.toFixed();
  world.basket;
});
BeforeAll(({ context }) => void context.db.toUpperCase());
`,
      }),
    ).toEqual(["steps.ts(7): TS2339"]);
  });
});

describe("defineSupport's builder", () => {
  test("the makers: `.context()`'s parameters `unknown`, cast or checked there; the context and World from what each returns; read unchecked or annotated, an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({ url: (parameters as { baseUrl: string }).baseUrl }))
    .world(({ context }) => ({ url: context.url })),
);

Given("an apple", ({ world }) => {
  world.url.startsWith("http");
  world.port;
});
BeforeAll(({ context }) => {
  context.url.startsWith("http");
});
defineSupport((sb) => sb.context(({ parameters }) => parameters.baseUrl));
defineSupport((sb) => sb.context(({ parameters }: { parameters: { baseUrl: string } }) => parameters));
`,
      }),
    ).toEqual([
      "support.ts(12): TS2339",
      "support.ts(17): TS18046",
      "support.ts(18): TS2345",
    ]);
  });

  test("the makers typed by hand, sync or async: checked against each other; a World reading a context there isn't, refused", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

interface Context { url: string }
interface World { url: string; total: number }

const { BeforeAll, Given } = defineSupport((sb) =>
  sb
    .context(async (): Promise<Context> => ({ url: "http://shop" }))
    .world(async ({ context }): Promise<World> => ({ url: context.url, total: 0 })),
);
Given("an apple", ({ world }) => void world.total.toFixed());
BeforeAll(({ context }) => void context.url.startsWith("http"));
const makeWorld = ({ context }: { context: Context }): World => ({ url: context.url, total: 0 });
defineSupport((sb) => sb.context((): Context => ({ url: "x" })).world(makeWorld));
// A World's maker short of its type, one reading another context, and one with no context at all.
defineSupport((sb) => sb.world((): World => ({ url: "x" })));
defineSupport((sb) => sb.context(() => ({ port: 1 })).world(makeWorld));
defineSupport((sb) => sb.world(makeWorld));
`,
      }),
    ).toEqual([
      "support.ts(17): TS2741",
      "support.ts(18): TS2345",
      "support.ts(19): TS2345",
    ]);
  });

  test("without makers: the World and the context `unknown`; the result the support's functions alone", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const support = defineSupport();
const { BeforeAll, Given } = support;
defineSupport((sb) => sb.parameterType("n", { regexp: /\\d/ })).Given("{n}", ({ world }, n) => {
  n.toUpperCase();
  world.cart;
});
Given("an apple", ({ world }) => {
  world.cart;
});
BeforeAll(({ context }) => {
  context.parameters;
});
support.extend;
support.parameterType;
defineSupport((sb) => sb.world(() => 1)).define;
`,
      }),
    ).toEqual([
      "steps.ts(8): TS18046",
      "steps.ts(11): TS18046",
      "steps.ts(14): TS18046",
      "steps.ts(16): TS2339",
      "steps.ts(17): TS2339",
      "steps.ts(18): TS2339",
    ]);
  });

  test("its stages: each call takes away what may not follow it; any stage ends it; a parameter type's name once, a built-in one's never; no call of the builder itself", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { createExtension, defineSupport } from "@lotun/vitest-cucumber";

const ext = createExtension((eb) => eb);
defineSupport((sb) =>
  sb.extend({ ext }).extend({ again: ext }).context(() => ({ n: 1 })).world(({ context }) => ({ m: context.n }))
    .parameterType("a", { regexp: /a/ }).parameterType("b", { regexp: /b/ }).define(() => undefined).define(() => undefined),
);
defineSupport((sb) => sb.context(() => ({ c: 1 }))).BeforeAll(({ context }) => void context.c.toFixed());
defineSupport((sb) => sb.define(() => undefined).world(() => ({})));
defineSupport((sb) => sb.define(() => undefined).extend({ ext }));
defineSupport((sb) => sb.define(() => undefined).parameterType("p", { regexp: /x/ }));
defineSupport((sb) => sb.world(() => ({})).context(() => ({})));
defineSupport((sb) => sb.world(() => ({})).world(() => ({})));
defineSupport((sb) => sb.context(() => ({})).context(() => ({})));
defineSupport((sb) => sb.context(() => ({})).extend({ ext }));
defineSupport((sb) => sb.parameterType("p", { regexp: /x/ }).world(() => ({})));
defineSupport((sb) => sb.parameterType("n", { regexp: /\\d/ }).parameterType("n", { regexp: /\\d/ }));
defineSupport((sb) => sb.parameterType("int", { regexp: /\\d/ }));
defineSupport((sb) => sb({ world: () => 1 }));
`,
      }),
    ).toEqual([
      "support.ts(10): TS2339",
      "support.ts(11): TS2339",
      "support.ts(12): TS2339",
      "support.ts(13): TS2339",
      "support.ts(14): TS2339",
      "support.ts(15): TS2339",
      "support.ts(16): TS2339",
      "support.ts(17): TS2339",
      "support.ts(18): TS2345",
      "support.ts(19): TS2345",
      "support.ts(20): TS2349",
    ]);
  });

  test("a `timeout` of its own (a number, a tag's name) on every step, hook, maker and parameter type; each its `signal`; the makers' results inferred as without options", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { createExtension, defineSupport } from "@lotun/vitest-cucumber";

const shop = createExtension((eb) =>
  eb
    .context({ timeout: 60_000 }, async ({ parameters, signal }) => ({ url: String(parameters), signal }))
    .world({ timeout: "slowSetup" }, ({ context }) => ({ page: context.url })),
);
const support = defineSupport((sb) =>
  sb
    .extend({ shop })
    .context({ timeout: 0 }, ({ extensions, signal }) => ({ url: extensions.shop.url, stopped: signal.aborted }))
    .world({}, async ({ context, extensions, signal }) => ({
      page: extensions.shop.page,
      stopped: context.stopped || signal.aborted,
    }))
    .parameterType("card", {
      regexp: /\\d+/,
      timeout: 2_000,
    }, async ({ world, signal }, text) => ({ page: world.page, last: Number(text), signal })),
);
const { Given, Before, AfterStep, BeforeAll, AfterAll } = support;
Given("a {card}", ({ world, signal }, card) => {
  world.page.toUpperCase();
  card.last.toFixed();
  card.signal.throwIfAborted();
  signal.throwIfAborted();
});
Before({ tags: "@slow", timeout: 5_000 }, ({ world, signal }) => void [world.page.length, signal.aborted]);
AfterStep({ timeout: "slowHook" }, ({ pickleStep, signal }) => void [pickleStep.text, signal.aborted]);
BeforeAll({ timeout: 5_000 }, ({ context, signal }) => void [context.url.length, signal.aborted]);
AfterAll({}, ({ context }) => void context.url.length);

Given("{int} of {card}", { timeout: "@slow" }, ({ world, dataTable }, count, card) => {
  world.page.toUpperCase();
  dataTable?.raw();
  count.toFixed();
  card.last.toFixed();
});
Given(/x/, { timeout: 0 }, async ({ signal }, ...args) => void [signal.aborted, args.length]);
Given("a {card}", { timeout: 1 }, (_, card) => void card.first);
Given("a step", { timeout: true }, () => {});
Given("a step", { tags: "@slow" }, () => {});
Given("a step", { timeout: 1 });
Before({ timeout: true }, () => {});
BeforeAll({ tags: "@slow" }, () => {});
Given("a {card}", ({ world }) => void world.basket);
defineSupport((sb) => sb.context({ timeout: 1 }));
defineSupport((sb) => sb.context({ timeout: 1 }, () => ({ n: 1 })).world({ timeout: 1 }, ({ context }) => context.m));
defineSupport((sb) => sb.world({ timeout: 1 }, () => ({ n: 1 }))).Given("a", ({ world }) => void world.m);
defineSupport((sb) => sb.parameterType("p", { regexp: /x/, transformer: () => 1 }));
`,
      }),
    ).toEqual([
      "steps.ts(41): TS2339",
      "steps.ts(42): TS2322",
      "steps.ts(43): TS2353",
      "steps.ts(44): TS2353",
      "steps.ts(45): TS2322",
      "steps.ts(46): TS2353",
      "steps.ts(47): TS2339",
      "steps.ts(48): TS2353",
      "steps.ts(49): TS2339",
      "steps.ts(50): TS2339",
      "steps.ts(51): TS2353",
    ]);
  });

  test("`.timeouts()`: the project's defaults, once, after `.extend()` and before `.context()`; what comes after typed as without it; not an extension's", () => {
    expect(
      typeErrors({
        "a.ts": `
import { createExtension, defineSupport, type Builder, type SupportBuilder } from "@lotun/vitest-cucumber";

const shop = createExtension((eb) => eb.world(() => ({ total: 1 })));
defineSupport((sb) =>
  sb
    .extend({ shop })
    .timeouts({ step: 5_000, hook: 0, globalHook: 60_000 })
    .context(() => ({ url: "" }))
    .world(({ context, extensions }) => ({ url: context.url, total: extensions.shop.total }))
    .define(({ Given }) => {
      Given("a", ({ world }) => {
        world.total.toFixed();
        world.url.trim();
      });
    }),
);
const own = (sb: SupportBuilder) => sb.timeouts({ step: 5_000 }).world(() => ({ n: 1 }));
const shared = (sb: Builder) => sb.world(() => ({ n: 1 }));
defineSupport(own);
defineSupport(shared);
createExtension(shared);
defineSupport((sb) => sb.timeouts({}).timeouts({}));
defineSupport((sb) => sb.timeouts({}).extend({ shop }));
defineSupport((sb) => sb.context(() => 1).timeouts({}));
defineSupport((sb) => sb.timeouts({ steps: 5 }));
defineSupport((sb) => sb.timeouts({ step: "slow" }));
createExtension((eb) => eb.timeouts({ step: 5 }));
`,
      }),
    ).toEqual([
      "a.ts(23): TS2339",
      "a.ts(24): TS2339",
      "a.ts(25): TS2339",
      "a.ts(26): TS2561",
      "a.ts(27): TS2322",
      "a.ts(28): TS2339",
    ]);
  });

  test("`.define()`: the builder's functions, typed as its result's", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport((sb) =>
  sb
    .context(() => ({ db: "up" }))
    .world(() => ({ cart: [] as string[] }))
    .parameterType("item", { regexp: /\\w+/ })
    .define(({ Given, Before, BeforeAll }) => {
      Given("an {item}", ({ world }, item) => void world.cart.push(item));
      Before(({ world }) => void world.cart.length);
      BeforeAll(({ context }) => void context.db.toUpperCase());
      Given("a {item}", ({ world }) => void world.basket);
    }),
);
`,
      }),
    ).toEqual(["steps.ts(13): TS2339"]);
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
  eb.context(() => ({ currency: "$" })).parameterType("money", { regexp: /\\$\\d+/ }, (_, text) => Number(text.slice(1))),
);

export const cartSteps = createExtension((eb) =>
  eb
    .extend({ money })
    .context(({ extensions }) => ({ currency: extensions.money.currency }))
    .world(({ context }) => ({ cart: new Cart(), currency: context.currency }))
    .parameterType("sku", { regexp: /[A-Z]{3}-\\d+/ })
    .define(({ Given, Before }) => {
      Before(({ world }) => void world.cart.total.toFixed());
      Given("an item {sku} costing {money}", ({ world }, sku, price) => {
        world.cart.add(price);
        sku.toUpperCase();
        world.currency.toUpperCase();
      });
    }),
);
`;

describe("an extension", () => {
  test("a step package's: its own objects and types, those it extends, the project's own beside them; its makers reading each by its name", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartSteps, money } from "./cart.ts";

const support = defineSupport((sb) =>
  sb
    .extend({ cartSteps })
    .extend({ money })
    .context(({ extensions }) => ({ sign: extensions.money.currency, steps: extensions.cartSteps.currency }))
    .world(({ context, extensions }) => ({ user: "ann", sign: context.sign, cart: extensions.cartSteps.cart }))
    .parameterType("color", { regexp: /red|blue/ }, ({ world }, text) => ({ color: text, user: world.user, total: world.cart.total })),
);

support.Given("{money} in {color} for {sku}", ({ world }, price, color, sku) => {
  price.toFixed();
  color.user.toUpperCase();
  color.total.toFixed();
  sku.toUpperCase();
  world.cart.add(price);
  world.sign.toUpperCase();
});
support.BeforeAll(({ context }) => {
  context.sign.toUpperCase();
  context.steps.toUpperCase();
});
`,
      }),
    ).toEqual([]);
  });

  test("another's objects as its own, the code reading `extensions`, a name its builder didn't give, the context's maker reading a World, a name twice, no name, a type nobody defines, a transformer reading what its World lacks: errors", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "types.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

export const sizes = createExtension((eb) =>
  eb.world(() => ({ cart: [] as string[] })).parameterType("size", { regexp: /S|M|L/ }, ({ world }, text) => world.sizes[text]),
);
export const unknownType = createExtension((eb) =>
  eb.define(({ Given }) => Given("{color} item", (_, color) => void color.toUpperCase())),
);
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartSteps, money } from "./cart.ts";

const support = defineSupport((sb) => sb.extend({ cartSteps }));
// The extension's World isn't the support's (none: \`unknown\`).
support.Given("a cart", ({ world }) => void world.cart);
// The code gets nothing of what its builder extends.
support.Given("money", ({ extensions }) => void extensions);
support.BeforeAll(({ extensions }) => void extensions);
// money, named by cartSteps, not by the support.
defineSupport((sb) => sb.extend({ cartSteps }).world(({ extensions }) => extensions.money));
// The context's maker: each one's context, no World.
defineSupport((sb) => sb.extend({ cartSteps }).context(({ extensions }) => extensions.cartSteps.cart));
// An extension without a World: \`unknown\`.
defineSupport((sb) => sb.extend({ money }).world(({ extensions }) => extensions.money.cart));
// A parameter type of a name the support has already.
defineSupport((sb) => sb.extend({ cartSteps }).parameterType("money", { regexp: /x/ }));
// A name twice, in another \`.extend()\`.
defineSupport((sb) => sb.extend({ cartSteps }).extend({ cartSteps: money }));
// An extension unnamed, a name that isn't an extension.
defineSupport((sb) => sb.extend(money));
defineSupport((sb) => sb.extend({ money: "money" }));
// One extension under two names, and its own extension again: no error.
defineSupport((sb) => sb.extend({ cartSteps, cart: cartSteps }).extend({ money }));
`,
      }),
    ).toEqual([
      // A transformer reading what its World doesn't have.
      "types.ts(5): TS2339",
      // A step's parameter type no extension of its defines: \`unknown\`.
      "types.ts(8): TS18046",
      "support.ts(7): TS18046",
      "support.ts(9): TS2339",
      "support.ts(10): TS2339",
      "support.ts(12): TS2339",
      "support.ts(14): TS2339",
      "support.ts(16): TS18046",
      "support.ts(18): TS2345",
      "support.ts(20): TS2322",
      "support.ts(22): TS2345",
      "support.ts(23): TS2559",
    ]);
  });

  test("an extension of extensions, three levels and a diamond: their parameter types merged; a name of another's builder not its to read", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "shop.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import { cartSteps, money } from "./cart.ts";

export const payments = createExtension((eb) =>
  eb.world(() => ({ paid: 0 })).parameterType("tip", { regexp: /\\d+%/ }, ({ world }, text) => world.paid * parseInt(text)),
);
export const shop = createExtension((eb) =>
  eb
    .extend({ cartSteps, payments })
    .world(({ extensions }) => ({ cart: extensions.cartSteps.cart, paid: extensions.payments.paid }))
    .define(({ Given }) =>
      Given("{money} and {tip} for {sku}", ({ world }, price, tip, sku) => {
        world.cart.add(price + tip + world.paid);
        sku.toUpperCase();
      }),
    ),
);
export const all = createExtension((eb) =>
  eb.extend({ shop, money, cartSteps })
    .define(({ Then }) => Then("{tip} of {money}", (_, tip, price) => void (tip + price))),
);
createExtension((eb) => eb.extend({ shop }).world(({ extensions }) => extensions.payments));
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { all } from "./shop.ts";

defineSupport((sb) => sb.extend({ all }))
  .Given("{money}, {tip}, {sku}", (_, price, tip, sku) => void [price + tip, sku.toUpperCase()]);
`,
      }),
    ).toEqual(["shop.ts(23): TS2339"]);
  });

  test("a project's groups: its state and its types in extensions of their own, each group extending them and making its World of theirs, the support its groups; no cycle", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "shop.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

export const shop = createExtension((eb) =>
  eb.context(async () => ({ catalog: ["apple"] })).world(() => ({ cart: [] as string[] })),
);
`,
        "parameterTypes.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import { shop } from "./shop.ts";

export const shopTypes = createExtension((eb) =>
  eb
    .extend({ shop })
    .context(({ extensions }) => extensions.shop)
    .world(({ context }) => ({ catalog: context.catalog }))
    .parameterType("item", { regexp: /\\w+/ }, ({ world }, name) => world.catalog.find((item) => item === name)),
);
`,
        "cart.ts": `
import { createExtension } from "@lotun/vitest-cucumber";
import { shopTypes } from "./parameterTypes.ts";
import { shop } from "./shop.ts";

export const cartSteps = createExtension((eb) =>
  eb
    .extend({ shop, shopTypes })
    .world(({ extensions }) => extensions.shop)
    .define(({ Given, BeforeAll }) => {
      Given("the cart has {item}", ({ world }, item) => void world.cart.push(item ?? "none"));
      // An extension's run hooks: its context, \`unknown\` without a \`.context()\`.
      BeforeAll(({ context }) => void context.db);
    }),
);
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartSteps } from "./cart.ts";
import { shop } from "./shop.ts";

export const support = defineSupport((sb) =>
  sb.extend({ shop, cartSteps }).world(({ extensions }) => ({ cart: extensions.shop.cart })),
);
support.Given("{item} again", ({ world }, item) => void world.cart.push(item ?? "none"));

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
      }),
    ).toEqual(["cart.ts(13): TS18046"]);
  });

  test("an extension calling the root's functions, the support registered and extending it: the registered types, no cycle (the extension's type never reads them)", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "flights.ts": `
import { Before, createExtension, Given } from "@lotun/vitest-cucumber";

export const flights = createExtension((eb) =>
  eb.define(() => {
    Given("I fly from {airport}", ({ world }, airport) => {
      airport.toUpperCase();
      world.code.toFixed();
      const wrong: number = airport;
    });
    Before(({ world }) => void world.code.toFixed());
  }),
);
`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { flights } from "./flights.ts";

export const support = defineSupport((sb) =>
  sb.extend({ flights }).world(() => ({ code: 7 })).parameterType("airport", { regexp: /[A-Z]{3}/ }),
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

  test("its builder: no type argument, no call of its own", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

createExtension((eb) => eb.world(() => ({ cart: [] as string[] })).define(({ Given }) => Given("x", ({ world }) => void world.cart)));
createExtension((eb) => eb<{ cart: string[] }>());
createExtension((eb) => eb({ world: () => 1 }));
createExtension((eb) => eb.define(({ Given }) => Given("x", ({ world }) => void world.cart)));
`,
      }),
    ).toEqual([
      "steps.ts(5): TS2349",
      "steps.ts(6): TS2349",
      "steps.ts(7): TS18046",
    ]);
  });
});

describe("hooks and steps", () => {
  test("a step's data in its first object, the expression's arguments after it", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import type { DataTable } from "@lotun/vitest-cucumber";
import { Given } from "@lotun/vitest-cucumber";

Given("{int} rows", ({ dataTable, docString }, count) => {
  count.toFixed();
  const table: DataTable | undefined = dataTable;
  docString?.content.toUpperCase();
  docString?.mediaType?.toUpperCase();
  dataTable.raw();
});
Given("{int} alone", (_, count, data) => void [count, data]);
Given(/^(\\d+) regexp$/, (_, count) => void count.toFixed());
`,
      }),
    ).toEqual([
      "steps.ts(10): TS18048",
      "steps.ts(12): TS2345",
      "steps.ts(13): TS18046",
    ]);
  });

  test("each hook kind its own parameter in its one object, hooks' options `{ tags, timeout }` (a run hook's no tags), a step's `{ timeout }`", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { AfterAll, After, AfterStep, Before, BeforeAll, BeforeStep, Given } from "@lotun/vitest-cucumber";

Before(({ world, gherkinDocument, pickle }) => void [world, gherkinDocument, pickle]);
After(({ pickle, result, error }) => void [pickle, result.status, error]);
BeforeStep(({ pickle, pickleStep }) => void [pickle, pickleStep.text]);
AfterStep(({ pickleStep, result, error }) => void [pickleStep, result?.status, error]);
Before({ tags: "@smoke" }, () => undefined);
AfterStep({}, () => undefined);
BeforeAll(({ context }) => void context);
AfterAll(() => undefined);
Given("a step", () => undefined);
Before(({ result }) => void result);
BeforeStep(({ result }) => void result);
After(({ testCaseStartedId }) => void testCaseStartedId);
AfterStep(({ testStepId }) => void testStepId);
Before("@smoke", () => undefined);
After({ name: "cleanup" }, () => undefined);
BeforeStep({ timeout: 100 }, () => undefined);
BeforeAll({ timeout: 100 }, () => undefined);
Given("a step", { name: "slow" }, () => undefined);
Before((_: unknown, parameter: unknown) => void parameter);
BeforeAll(({ world }) => void world);
Given("a step", ({ extensions }) => void extensions);
After(({ extensions }) => void extensions);
BeforeAll(({ extensions }) => void extensions);
`,
      }),
    ).toEqual([
      // What another kind gets, and the message-stream ids: none.
      "steps.ts(13): TS2339",
      "steps.ts(14): TS2339",
      "steps.ts(15): TS2339",
      "steps.ts(16): TS2339",
      // Tags as a string, a name: no such option.
      "steps.ts(17): TS2559",
      "steps.ts(18): TS2353",
      "steps.ts(21): TS2353",
      // A hook's second argument; a run hook's World: none.
      "steps.ts(22): TS2345",
      "steps.ts(23): TS2339",
      // What the builder extends: no code's.
      "steps.ts(24): TS2339",
      "steps.ts(25): TS2339",
      "steps.ts(26): TS2339",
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

After(({ result }) => {
  const failed: boolean = result?.status === Status.FAILED;
  const wrong = result?.status === Status.BROKEN;
});
AfterStep(({ result }) => {
  const passed: boolean = result?.status === Status.PASSED;
  const unchecked = result.status;
});
`,
      }),
    ).toEqual(["steps.ts(6): TS2339", "steps.ts(10): TS18048"]);
  });
});

test("types a step's argument as its transformer's result, else as the match", () => {
  expect(
    typeErrors({
      "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

type Same<A, B> =
  (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;
const is = <A, B>(same: Same<A, B>) => same;
const options = { regexp: /.+/ };

const { Given } = defineSupport((sb) =>
  sb
    .world(() => ({}))
    .parameterType("any", options, (_, text) => JSON.parse(text))
    .parameterType("anyLater", options, async (_, text) => JSON.parse(text))
    .parameterType("unknown", options, (_, text): unknown => JSON.parse(text))
    .parameterType("later", options, async (_, text) => Number(text))
    .parameterType("match", options),
);

Given("{any}", (_, value) => { is<typeof value, any>(true); });
Given("{anyLater}", (_, value) => { is<typeof value, any>(true); });
Given("{unknown}", (_, value) => { is<typeof value, unknown>(true); });
Given("{later}", (_, value) => { is<typeof value, number>(true); });
Given("{match}", (_, value) => { is<typeof value, string>(true); });
`,
    }),
  ).toEqual([]);
});
