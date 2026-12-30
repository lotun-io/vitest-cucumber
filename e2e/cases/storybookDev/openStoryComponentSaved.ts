import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import {
  buttonFeature,
  pressed,
  pressedStory,
  project,
  supportWithHooks,
} from "./_meta.ts";

/** The button, a comment `note` on it, updated in place as it's saved (as React's Fast Refresh does). */
const button = (note: string) => `
import { createElement } from "react";

// ${note}
export const Button = ({ label }: { label: string }) =>
  createElement("button", null, label);

if (import.meta.hot) {
  import.meta.hot.accept();
}
`;

/** The hooks' file, which imports the button, and `more` after its hook. */
const hooks = (more = "") => `
import { Button } from "../../src/Button.ts";
import { BeforeAll } from "../support/api.ts";

// \`console.error\`: the console check reads a page's errors and groups.
BeforeAll(() => {
  console.error(\`BeforeAll ran, for \${Button.name}\`);
});
${more}`;

/** The feature, a line above its scenario saying `note`. */
const feature = (note: string) =>
  buttonFeature().replace(
    "  Scenario: Pressed",
    `  # ${note}\n  Scenario: Pressed`,
  );

const beforeAll = "BeforeAll ran, for Button";

export default testCase({
  name: "a component saved that a support file imports: updated in place, and the page keeps its one runtime",
  // Vite gives what imports a changed module a new address, up to who accepts the change. The runtime
  // with another address would be a second one: its BeforeAll hooks run again, its steps undefined
  // once the page is loaded again.
  files: project({
    "src/Button.ts": button("Saved never"),
    "features/support/api.ts": supportWithHooks,
    "features/steps/hooks.ts": hooks(),
    "features/button.feature": feature("Saved never"),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, {
        story: pressed("Primary"),
        console: beforeAll,
      }),
    ),
  ],
  watch: [
    {
      file: "src/Button.ts",
      text: button("Saved once"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            story: pressed("Primary"),
            plays: 0,
          }),
        ),
      ],
    },
    {
      // Its stories module is loaded anew, and with it what gives the feature to the runtime.
      file: "features/button.feature",
      text: feature("Saved once"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, { story: pressed("Primary") }),
        ),
      ],
    },
    {
      file: "features/steps/hooks.ts",
      text: hooks("\n// Saved once\n"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            reloaded: true,
            story: pressed("Primary"),
            console: beforeAll,
          }),
        ),
      ],
    },
  ],
});
