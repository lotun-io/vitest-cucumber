// What Guides › Support code › Cucumber compatibility says, checked: not quoted.
import {
  Before,
  BeforeAll,
  context as cucumberContext,
  world as cucumberWorld,
} from "@cucumber/cucumber";
import { After, BeforeAll as pluginBeforeAll } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

// "`BeforeAll` and `AfterAll` get the run's context as `this`": the plugin's own gets it in its
// argument, `{ context }`, its `parameters` typed by `.context()`.
let runParameters: unknown;
let runContext: unknown;
pluginBeforeAll(({ context }) => {
  const baseUrl: string = context.parameters.baseUrl;
  expect(baseUrl).toBe("https://shop.example");
  runContext = context;
  runParameters = context.parameters;
});
BeforeAll(function (this: unknown) {
  expect(this).toBe(runContext);
  // Cucumber's `context` export: a proxy reading that same context.
  expect(cucumberContext.parameters).toBe(runParameters);
});

// "One World for both": Cucumber's hook gets it as `this`, the plugin's in its argument,
// `{ world }`, and Cucumber's `world` export reads the same value.
let cucumberThis: unknown;
Before(function (this: unknown) {
  cucumberThis = this;
});
After(({ world }) => {
  expect(world).toBe(cucumberThis);
  // Cucumber's `world` export: a proxy reading that same World.
  expect(cucumberWorld.cart).toBe(world.cart);
  // Each World's parameters: a copy of the run's, typed by `.context()`.
  const baseUrl: string = world.parameters.baseUrl;
  expect(baseUrl).toBe("https://shop.example");
  expect(world.parameters).not.toBe(runParameters);
});
