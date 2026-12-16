// The root's `Given`, `When`, … typed by what a project registers (`Register`, `../api.ts`): each
// case a TypeScript program of its own (a `Register` in the repo's program would type every file of
// it), its files in a folder of their own, `@lotun/vitest-cucumber` this package's `src/index.ts`.
// And a step package's types (`Support`, `ParameterTypes`), against a project taking it
// (`defineSupport()`'s chain, `.extend()`).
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

export const support = defineSupport()
  .context(({ parameters }) => ({
    parameters: parameters as { baseUrl: string },
    db: undefined as string | undefined,
  }))
  // Its context typed by \`.context()\`'s function.
  .world(async (context) => ({ cart: [] as string[], url: context.parameters.baseUrl }))
  .extend({
    parameterTypes: {
      color: { regexp: /red|blue/, transformer: (_world, s) => s as "red" | "blue" },
    },
  });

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

  test("`.context()`'s parameters `unknown`, cast or checked there: the context and World from what it returns; read unchecked or annotated, an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport()
  .context(({ parameters }) => ({ url: (parameters as { baseUrl: string }).baseUrl }))
  .world((context) => ({ url: context.url }));

Given("an apple", (world) => {
  world.url.startsWith("http");
  world.port;
});
BeforeAll((context) => {
  context.url.startsWith("http");
});
defineSupport().context(({ parameters }) => parameters.baseUrl);
defineSupport().context(({ parameters }: { parameters: { baseUrl: string } }) => parameters);
`,
      }),
    ).toEqual([
      "world.ts(10): TS2339",
      "world.ts(15): TS18046",
      "world.ts(16): TS2345",
    ]);
  });

  test("`.world()`'s argument annotated: checked against the context, refused without one", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport()
  .context(() => ({ url: "http://shop" }))
  .world((context: { url: string }) => ({ url: context.url }));

Given("an apple", (world) => void world.url.startsWith("http"));
BeforeAll((context) => void context.url.startsWith("http"));
// A context without what it reads, and none at all.
defineSupport().context(() => ({ port: 1 })).world((context: { url: string }) => context.url);
defineSupport().world((context: { url: string }) => context.url);
`,
      }),
    ).toEqual(["world.ts(11): TS2345", "world.ts(12): TS2345"]);
  });

  test("the chain's order: `.context()`, `.world()`, `.extend()`, the first two once each", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport().world(() => 1).context(() => 2);
defineSupport().extend({}).world(() => 1);
defineSupport().world(() => 1).world(() => 2);
defineSupport().context(() => 1).context(() => 2);
defineSupport().context(() => 1).world(() => 2).extend({}).extend({});
`,
      }),
    ).toEqual([
      "world.ts(4): TS2339",
      "world.ts(5): TS2339",
      "world.ts(6): TS2339",
      "world.ts(7): TS2339",
    ]);
  });

  test("without `context` and `world`: both `undefined`", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport().extend({});

Given("an apple", (world) => {
  const none: undefined = world;
  world.cart;
});
BeforeAll((context) => {
  const none: undefined = context;
  context.parameters;
});
`,
      }),
    ).toEqual(["steps.ts(8): TS18048", "steps.ts(12): TS18048"]);
  });
});

const cartPackage = `
import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";

export class Cart {
  total = 0;
  add(price: number) {
    this.total += price;
  }
}

export const cartParameterTypes = {
  money: {
    regexp: /\\$\\d+/,
    // Its World typed by \`satisfies\`, its result kept.
    transformer: (world, text) => world.cart.total + Number(text.slice(1)),
  },
  sku: { regexp: /[A-Z]{3}-\\d+/ },
} satisfies ParameterTypes<{ cart: Cart }>;

export const cartSteps = ({
  Given,
}: Support<{
  world: { cart: Cart };
  parameterTypes: typeof cartParameterTypes;
}>) => {
  Given("an item {sku} costing {money}", (world, sku, price) => {
    world.cart.add(price);
    sku.toUpperCase();
  });
};

export const cartExtension = { parameterTypes: cartParameterTypes, steps: cartSteps };
`;

describe("a step package", () => {
  test("its parameter types and steps by `.extend()`, the project's own beside them", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartExtension } from "./cart.ts";

const support = defineSupport()
  .world(() => ({ cart: new Cart(), user: "ann" }))
  .extend(cartExtension)
  .extend({
    parameterTypes: {
      color: {
        regexp: /red|blue/,
        transformer: (world, text) => ({ color: text, user: world.user }),
      },
    },
    steps: ({ Given }) => {
      Given("{money} in {color}", (world, price, color) => {
        price.toFixed();
        color.user.toUpperCase();
        world.user.toUpperCase();
      });
    },
  });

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

  test("with a `.world()` reading the context, sync, async or annotated", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartExtension } from "./cart.ts";

defineSupport()
  .context(() => ({ user: "ann" }))
  .world((context) => ({ cart: new Cart(), user: context.user }))
  .extend(cartExtension);
defineSupport()
  .context(async ({ parameters }) => ({ user: String(parameters) }))
  .world(async (context) => ({ cart: new Cart(), user: context.user }))
  .extend(cartExtension);
defineSupport()
  .context(() => ({ user: "ann" }))
  .world((context: { user: string }) => ({ cart: new Cart(), user: context.user }))
  .extend(cartExtension);
`,
      }),
    ).toEqual([]);
  });

  test("a World without what the package needs, steps without their parameter types, no World, a name twice: errors", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "cart.ts": cartPackage,
        "types.ts": `
import type { ParameterTypes } from "@lotun/vitest-cucumber";

export const types = {
  size: { regexp: /S|M|L/, transformer: (world, text) => world.sizes[text] },
} satisfies ParameterTypes<{ cart: string[] }>;
`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart, cartExtension, cartSteps } from "./cart.ts";

// A World without a cart.
defineSupport().world(() => ({ user: "ann" })).extend(cartExtension);
// Its steps without its parameter types.
defineSupport().world(() => ({ cart: new Cart() })).extend({ steps: cartSteps });
// No World at all.
defineSupport().extend(cartExtension);
// A parameter type of a name the support has already.
defineSupport().world(() => ({ cart: new Cart() })).extend(cartExtension).extend({ parameterTypes: { money: { regexp: /x/ } } });
`,
      }),
    ).toEqual([
      // A transformer reading what its World doesn't have.
      "types.ts(5): TS2339",
      "world.ts(6): TS2345",
      // Its steps' parameter types aren't taken for definitions (`Extension`'s `NoInfer`).
      "world.ts(8): TS2322",
      "world.ts(10): TS2345",
      "world.ts(12): TS2322",
    ]);
  });

  test("`Support` by what it needs: alone, any project; a context, a project with one", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport, type Support } from "@lotun/vitest-cucumber";

const anyProject = { steps: ({ Given }: Support) => Given("x", (world) => void world) };
const withContext = { steps: ({ BeforeAll }: Support<{ context: object }>) => BeforeAll(() => undefined) };

defineSupport().extend(anyProject);
defineSupport().world(() => 1).extend(anyProject);
defineSupport().context(() => ({ db: "x" })).extend(withContext);
defineSupport().extend(withContext);
`,
      }),
    ).toEqual(["world.ts(10): TS2345"]);
  });

  test("an extension's steps with its own parameter types and the support's earlier ones: inline, or declared in a file of its own; before them, refused", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "types.ts": `
import type { ParameterTypes } from "@lotun/vitest-cucumber";

export const money = {
  money: { regexp: /\\$\\d+/, transformer: (_world, text) => Number(text.slice(1)) },
} satisfies ParameterTypes;
`,
        "extension.ts": `
import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";
import type { money } from "./types.ts";

const parameterTypes = {
  item: { regexp: /\\w+/, transformer: (_world, text) => ({ item: text }) },
} satisfies ParameterTypes;

export const itemExtension = {
  parameterTypes,
  steps: ({ Given }: Support<{ parameterTypes: typeof parameterTypes & typeof money }>) => {
    Given("an {item} costing {money}", (_world, item, price) => void [item.item, price.toFixed()]);
  },
};
`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { itemExtension } from "./extension.ts";
import { money } from "./types.ts";

defineSupport()
  .extend({ parameterTypes: money })
  .extend(itemExtension)
  .extend({
    parameterTypes: { color: { regexp: /red|blue/ } },
    steps: ({ Given }) => {
      Given("a {color} {item} costing {money}", (_world, color, item, price) => void [color.toUpperCase(), item.item, price.toFixed()]);
    },
  });
// Before the parameter types its steps use.
defineSupport().extend(itemExtension).extend({ parameterTypes: money });
`,
      }),
    ).toEqual(["world.ts(16): TS2345"]);
  });

  test("the project's own, in a file of its own, its World imported from the support's file: no cycle", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartExtension } from "./extension.ts";

export class World {
  cart: string[] = [];
}

export const support = defineSupport()
  .world(() => new World())
  .extend(cartExtension);

support.Given("{item} again", (world, item) => {
  world.cart.push(item.toUpperCase());
});
`,
        "extension.ts": `
import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";
import type { World } from "./world.ts";

const parameterTypes = {
  item: { regexp: /\\w+/, transformer: (world, text) => \`\${text} of \${String(world.cart.length)}\` },
} satisfies ParameterTypes<World>;

export const cartExtension = {
  parameterTypes,
  steps: ({ Given }: Support<{ world: World; parameterTypes: typeof parameterTypes }>) => {
    Given("an {item}", (world, item) => {
      world.cart.push(item);
    });
  },
};
`,
      }),
    ).toEqual([]);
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
