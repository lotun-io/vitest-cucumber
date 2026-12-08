// The preview annotation the preset adds to Storybook's own preview (`storybook dev`, a static
// build; story tests have none of it: `../../core/preset.ts`). Its `beforeAll` (Storybook's project
// hook, before any story renders) loads the support code and runs the BeforeAll hooks, and gives
// back the AfterAll hooks as its cleanup (which Storybook runs only as it sets its annotations up
// again in place, never on a reload or a closed tab). If they fail, nothing to clean up, and the
// error is each story's (its play runs them again, `./runtime.ts`), not Storybook's: Storybook
// shows a project `beforeAll`'s error, then throws it again, a rejection nobody handles in the page.
// The preview only.
import { afterAll, beforeAll as runBeforeAll } from "./runtime.ts";

/** Storybook's project `beforeAll`: the BeforeAll hooks, the AfterAll hooks its cleanup. */
export const beforeAll = async () => {
  try {
    await runBeforeAll();
  } catch {
    return undefined;
  }
  return afterAll;
};
