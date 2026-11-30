Feature: Node mode
  What only node mode has: the support code runs in a Vitest worker, a Node process, so a World's
  `attach` takes Node's data too, as cucumber's does (`src/worker/node/attachmentManager.ts`): a
  `Buffer`, attached as base64, and a readable stream, read to its end. A page has neither
  (`browser.feature`). And Vitest's test environments: a feature runs in each of its own (`node`,
  `jsdom`, `happy-dom`, `edge-runtime`), and a DOM one gives the steps and hooks its `document`, as
  it gives a plain test's, for the whole run or a feature file of its own (Vitest reads a
  `@vitest-environment` comment from the file's text: a Gherkin comment). What every mode has is in
  the other features.

  Scenario: A Buffer is attached as base64
    Given a file named "features/steps.ts" with:
      """
      import { Given, World } from "@cucumber/cucumber";
      
      Given("a step that attaches a Buffer", (world: World) => {
        world.attach(Buffer.from("bytes"), "application/octet-stream");
      });
      """
    And a file named "features/a.feature" with:
      """
      Feature: A
        Scenario: buffer
          Given a step that attaches a Buffer
      """
    When I run vitest in node mode
    Then it passes
    And the test "A > buffer" has the annotations:
      | TYPE       | MESSAGE                  | CONTENT TYPE             |
      | attachment | application/octet-stream | application/octet-stream |
  # Cucumber's `attach` of a stream returns a promise, unless it's given a callback, which it calls
  # once the stream ended.

  Scenario: A readable stream is attached once read, awaited or with a callback
    Given a file named "features/steps.ts" with:
      """
      import { Given, World } from "@cucumber/cucumber";
      import { Readable } from "node:stream";
      
      Given("a step that awaits a stream's attachment", async (world: World) => {
        await world.attach(Readable.from([Buffer.from("str"), Buffer.from("eam")]), {
          mediaType: "text/plain",
          fileName: "awaited.txt",
        });
      });
      
      Given("a step that attaches a stream with a callback", (world: World, done: () => void) => {
        world.attach(Readable.from([Buffer.from("str"), Buffer.from("eam")]), "text/plain", done);
      });
      """
    And a file named "features/a.feature" with:
      """
      Feature: A
        Scenario: streams
          Given a step that awaits a stream's attachment
          And a step that attaches a stream with a callback
      """
    When I run vitest in node mode
    Then it passes
    And the test "A > streams" has the annotations:
      | TYPE       | MESSAGE     | CONTENT TYPE |
      | attachment | awaited.txt | text/plain   |
      | attachment | text/plain  | text/plain   |
  # Cucumber's errors: a Buffer's or a stream's media type can't be guessed.

  Scenario Outline: A <data> without a media type fails its step
    Given a file named "features/steps.ts" with:
      """
      import { Given, World } from "@cucumber/cucumber";
      import { Readable } from "node:stream";
      
      Given("a step that attaches a Buffer", (world: World) => {
        world.attach(Buffer.from("bytes"));
      });
      
      Given("a step that attaches a stream", (world: World) => {
        return world.attach(Readable.from(["stream"]));
      });
      """
    And a file named "features/a.feature" with:
      """
      Feature: A
        Scenario: untyped
          Given a step that attaches a <data>
      """
    When I run vitest in node mode
    Then it fails
    And the scenario "untyped" fails with:
      """
      <message>
      """

    Examples:
      | data   | message                                      |
      | Buffer | Buffer attachments must specify a media type |
      | stream | Stream attachments must specify a media type |

  Scenario Outline: A feature runs in each of Vitest's environments (<environment>)
    Given a file named "features/steps.ts" with:
      """
      import { Before, Given, Then, World } from "@cucumber/cucumber";
      import { expect } from "vitest";
      
      class Cart extends World {
        items = 0;
      }
      
      Before((world: Cart) => {
        world.items = 0;
      });
      Given("{int} items in the cart", (world: Cart, items: number) => {
        world.items += items;
      });
      Then("the cart has {int} items", (world: Cart, items: number) => {
        expect(world.items).toBe(items);
      });
      """
    And a file named "features/a.feature" with:
      """
      Feature: A
        Scenario: adding
          Given 2 items in the cart
          And 3 items in the cart
          Then the cart has 5 items
      
        Scenario: adding again
          Given 1 items in the cart
          Then the cart has 1 items
      """
    When I run vitest in node mode with options:
      """
      { "environment": "<environment>" }
      """
    Then it passes
    And it runs the scenarios:
      | NAME         | STATUS |
      | adding       | passed |
      | adding again | passed |

    Examples:
      | environment  |
      | node         |
      | jsdom        |
      | happy-dom    |
      | edge-runtime |

  Scenario Outline: A DOM environment's document is the steps' and hooks' (<environment>)
    Given a file named "features/steps.ts" with:
      """
      import { Before, Given, Then, When, World } from "@cucumber/cucumber";
      import { expect } from "vitest";
      
      class Page extends World {
        clicks = 0;
      }
      
      Before((world: Page) => {
        document.body.replaceChildren();
        world.clicks = 0;
      });
      Given("a button on the page", (world: Page) => {
        const button = document.createElement("button");
        button.textContent = "Add";
        button.addEventListener("click", () => {
          world.clicks += 1;
        });
        document.body.append(button);
      });
      When("I click it {int} times", (world: Page, times: number) => {
        for (let click = 0; click < times; click += 1) {
          document.querySelector("button")?.click();
        }
      });
      Then("it was clicked {int} times", (world: Page, times: number) => {
        expect(world.clicks).toBe(times);
      });
      """
    And a file named "features/a.feature" with:
      """
      Feature: A
        Scenario: clicking
          Given a button on the page
          When I click it 2 times
          Then it was clicked 2 times
      
        Scenario: clicking again
          Given a button on the page
          When I click it 1 times
          Then it was clicked 1 times
      """
    When I run vitest in node mode with options:
      """
      { "environment": "<environment>" }
      """
    Then it passes
    And it runs the scenarios:
      | NAME           | STATUS |
      | clicking       | passed |
      | clicking again | passed |

    Examples:
      | environment |
      | jsdom       |
      | happy-dom   |

  Scenario: A feature file's `@vitest-environment` comment is its environment
    Given a file named "features/steps.ts" with:
      """
      import { Then } from "@cucumber/cucumber";
      import { expect } from "vitest";
      
      Then("the page has a document", () => {
        expect(typeof document).toBe("object");
      });
      Then("there is no document", () => {
        expect(typeof document).toBe("undefined");
      });
      """
    And a file named "features/dom.feature" with:
      """
      # @vitest-environment happy-dom
      Feature: DOM
        Scenario: in happy-dom
          Then the page has a document
      """
    And a file named "features/node.feature" with:
      """
      Feature: Node
        Scenario: in node
          Then there is no document
      """
    When I run vitest in node mode
    Then it passes
    And it runs the scenarios:
      | NAME         | STATUS |
      | in happy-dom | passed |
      | in node      | passed |
