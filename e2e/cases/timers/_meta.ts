import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "A setup file's fake timers (`vi.useFakeTimers()`, run before the support code loads) are the steps' own, but not\nwhat times them: the plugin's setup file, first in `setupFiles`, saved the real timers for the runtime (a cucumber\nstep's own timeout), and a test's timeout is Vitest's.",
  modes: ["node", "browser"],
});
