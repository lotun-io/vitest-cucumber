// A project's log of what ran (`log.txt`, at its root, which `written` checks), as a module of its
// own (`features/support/log.ts`: `log(line)`), each mode's: node mode appends to the file itself,
// a page can't (no file system) and asks main (the harness's browser command `appendLog`,
// `../features/support/harness.ts`), its lines in the order it sends them; Storybook's UI has no
// Vitest command either: its lines kept in the page (`__e2eLog`), saved as `log.txt` once its
// stories are read (`../features/support/storybookPreview.ts`). Story tests (`storybook`) have
// browser mode's: Vitest owns their pages, so a line leaves through its command.
import { byMode } from "../utils/cases.ts";

/** A page Vitest runs: no file system there, the line goes to main by the harness's command. */
const throughVitest = `
import { commands } from "vitest/browser";

// The e2e harness's command: \`line\` appended to \`log.txt\`, at the project's root.
export const log = (line: string) => {
  void commands.appendLog(line);
};
`;

/** Storybook's own UI's: no Vitest command there, the lines stay in the page. */
const inThePage = `
// Kept in the page: the e2e harness saves them as \`log.txt\`, at the project's root, once it
// read the stories.
const lines: string[] = ((globalThis as { __e2eLog?: string[] }).__e2eLog ??= []);

export const log = (line: string) => {
  lines.push(line);
};
`;

export const logModule = byMode({
  node: `
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const logFile = fileURLToPath(new URL("../../log.txt", import.meta.url));

export const log = (line: string) => {
  appendFileSync(logFile, \`\${line}\\n\`);
};
`,
  browser: throughVitest,
  // Story tests run in Vitest's page.
  storybook: throughVitest,
  "storybook-ui-build": inThePage,
  "storybook-ui-dev": inThePage,
});
