Feature: Browser engines
  The same passing feature in every mode, each browser engine its own (Chromium, Firefox and WebKit,
  in browser mode and in Storybook's story tests): its support code loads and runs in each engine's
  page, with its World, its hooks (a test run's, a scenario's, a tagged one, a step's), a step's
  arguments (a parameter, one of a custom parameter type, a data table, a doc string), an Outline's
  rows and a step's attachments. The engines differ in what the plugin reads only in their
  stacks: `stackframes.feature`'s plain tests and `failures.feature`'s names and causes, every mode
  too.

  Scenario Outline: A feature passes in every engine (<mode>)
    Given a file named "features/steps.ts" with:
      """
      import {
        After,
        AfterStep,
        Before,
        BeforeAll,
        BeforeStep,
        type DataTable,
        defineParameterType,
        Given,
        Then,
        When,
        World,
        setWorldConstructor,
      } from "@cucumber/cucumber";
      
      class Cart extends World {
        items: string[] = [];
        begun = 0;
        ended = 0;
      }
      setWorldConstructor(Cart);
      
      defineParameterType({
        name: "fruit",
        regexp: /apples|pears|plums|cherries|grapes/,
        transformer: (name: string) => ({ name }),
      });
      
      let started = false;
      BeforeAll(() => {
        started = true;
      });
      Before((world: Cart) => {
        world.log("a new cart");
      });
      Before({ tags: "@fresh and not @stale" }, (world: Cart) => {
        world.log("a fresh cart");
      });
      BeforeStep((world: Cart) => {
        world.begun += 1;
      });
      AfterStep((world: Cart) => {
        world.ended += 1;
      });
      After((world: Cart) => {
        world.log(`left with ${world.items.length} items`);
      });
      
      Given("a cart with:", (world: Cart, table: DataTable) => {
        world.items.push(...table.raw().map(([item = ""]) => item));
      });
      When("I add {fruit}", (world: Cart, fruit: { name: string }) => {
        world.items.push(fruit.name);
      });
      When("I add the note:", (world: Cart, note: string) => {
        world.attach(note, "text/plain");
      });
      Then("the cart has {int} items", (world: Cart, count: number) => {
        if (!started) {
          throw new Error("BeforeAll didn't run");
        }
        // This step's BeforeStep has run, its AfterStep not yet.
        if (world.begun === 0 || world.begun !== world.ended + 1) {
          throw new Error(`${world.begun} steps begun, ${world.ended} ended`);
        }
        if (world.items.length !== count) {
          throw new Error(`The cart has ${world.items.length} items: ${world.items.join(", ")}`);
        }
      });
      """
    And a file named "features/cart.feature" with:
      """
      Feature: Cart
        Background:
          Given the stories of "./cart.stories.tsx"
          And the "default" story
          And a cart with:
            | apples |
            | pears  |
      
        @fresh
        Scenario: adding an item
          When I add plums
          And I add the note:
            ```
            ripe ones
            ```
          Then the cart has 3 items
      
        Scenario Outline: adding <item>
          When I add <item>
          Then the cart has 3 items
      
          Examples:
            | item     |
            | cherries |
            | grapes   |
      """
    When I run vitest in <mode> mode
    Then it passes
    And it runs the scenarios:
      | NAME            | STATUS |
      | adding an item  | passed |
      | adding cherries | passed |
      | adding grapes   | passed |
    And the test "Cart > adding <item> > adding cherries" has the annotations:
      | TYPE | MESSAGE           | CONTENT TYPE |
      | log  | a new cart        |              |
      | log  | left with 3 items |              |
    And the test "Cart > adding an item" has the annotations:
      | TYPE       | MESSAGE           | CONTENT TYPE |
      | log        | a new cart        |              |
      | log        | a fresh cart      |              |
      | attachment | text/plain        | text/plain   |
      | log        | left with 3 items |              |

    Examples:
      | mode              |
      | node              |
      | browser           |
      | browser-firefox   |
      | browser-webkit    |
      | storybook         |
      | storybook-firefox |
      | storybook-webkit  |
