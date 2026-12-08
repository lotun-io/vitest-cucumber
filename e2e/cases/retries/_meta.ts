import { meta } from "../../utils/cases.ts";
import { logModule } from "../logModule.ts";

export { logModule };

export default meta({
  description:
    "Vitest retries a scenario's test (`retry`, or a Gherkin tag's own Vitest definition): each attempt runs the\nscenario again, its hooks and steps, whatever failed it (an undefined or pending step too: cucumber\nwouldn't retry it), its error the last attempt's.",
  modes: ["node", "browser", "storybook"],
});

// The files its cases share: a step that passes from a given attempt on, logging each attempt
// (`log.txt`, at the project's root: `../logModule.ts`).
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, When } = defineSupport();
`;

export const steps = `
import { Given } from "../support/api.ts";
import { log } from "../support/log.ts";

const attempts = new Map<string, number>();

Given("{string} passes on attempt {int}", (_world, name, passing) => {
  const attempt = (attempts.get(name) ?? 0) + 1;
  attempts.set(name, attempt);
  log(\`\${name} \${String(attempt)}\`);
  if (attempt < passing) {
    throw new Error(\`\${name}: attempt \${String(attempt)} failed\`);
  }
});
`;
