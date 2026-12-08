import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "cucumber's `attach`, `log` and `link` make nothing: nothing checked, a stream's promise resolved, its callback called, the stream unread",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/steps/cart.ts": `
import { Before, Given, World } from "@cucumber/cucumber";
import { Readable } from "node:stream";
import { log } from "../support/log.ts";

const stream = () =>
  new Readable({
    read() {
      log("stream read");
      this.push(null);
    },
  });

Before(function (this: World) {
  log(\`Before log: \${String(this.log("hello"))}\`);
});
Given("an empty cart", async function (this: World) {
  log(\`link: \${String(this.link("https://example.com"))}\`);
  // Cucumber's own would throw: a buffer needs a media type.
  log(\`buffer: \${String(this.attach(Buffer.from("x") as never))}\`);
  await this.attach(stream(), "text/plain");
  log("stream's promise resolved");
});
Given("a receipt", function (this: World, done: () => void) {
  this.attach(stream(), "text/plain", () => {
    log("stream's callback called");
    done();
  });
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Attaching
    Given an empty cart
    And a receipt
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Attaching": "passed" }),
      expect.written(
        "log.txt",
        `
Before log: undefined
link: undefined
buffer: undefined
stream's promise resolved
stream's callback called
`,
      ),
    ),
  ],
});
