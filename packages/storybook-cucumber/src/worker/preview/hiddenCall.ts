// A hook's code in the Interactions panel. Storybook's instrumenter holds an interaction only
// outside of every other call (the panel's step debugger: it waits for a click), so a hook's own
// `userEvent.click()` would be held inside the hook, its limit running. A call of the instrumenter's
// around the hook, one it never holds and gives no row, keeps the hook's interactions running: the
// panel holds the scenario's steps alone, each before it starts. The preview only.
import { instrument } from "storybook/internal/instrumenter";

/** Runs `code` as a call the panel neither holds nor shows; its failure is the caller's to keep. */
export const { hiddenCall } = instrument(
  {
    hiddenCall: async (code: () => Promise<unknown>) => {
      await code().catch(() => undefined);
    },
  },
  { intercept: false },
);
