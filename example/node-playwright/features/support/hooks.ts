import { After, AfterAll, Before, BeforeAll, Status } from "@cucumber/cucumber";
import type { Browser } from "@playwright/test";
import { chromium } from "@playwright/test";
import type { PlaywrightWorld } from "./world.ts";

let browser: Browser;

// One browser for the worker's scenarios, a fresh context and page for each.
BeforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});

AfterAll(async () => {
  await browser.close();
});

Before(async (world: PlaywrightWorld) => {
  world.browser = browser;
  world.context = await browser.newContext();
  world.page = await world.context.newPage();
});

// A failed scenario's page as a screenshot, attached to its test.
After(async (world: PlaywrightWorld, { result }) => {
  if (result?.status === Status.FAILED) {
    world.attach(await world.page.screenshot(), "image/png");
  }
  await world.context.close();
});
