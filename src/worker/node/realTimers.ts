// The timers and clock as they are before any of the project's setup files run (this module first
// evaluated by the plugin's own setup file, first in `setupFiles`: `./setupFile.ts`), so a setup
// file's fake timers (`vi.useFakeTimers()`) neither stop a step's timeout nor change a duration.
import { currentTimers } from "@lotun/cucumber-runtime";

export const realTimers = currentTimers();
