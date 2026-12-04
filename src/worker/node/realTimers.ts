// The timers and clock as they are before any of the project's setup files run (this module first
// evaluated by the plugin's own setup file, first in `setupFiles`: `./setupFile.ts`; a module, so
// cached: once per worker), so a setup file's fake timers (`vi.useFakeTimers()`) neither stop a
// step's timeout nor change a duration. If Vitest's timers are already fake (`vi.isFakeTimers()`),
// a setup file ran first (one that a plugin's async `configureVitest` put first after the plugin's
// did, `sequence.setupFiles: "parallel"`): the saved timers would be the fakes and a step's own
// timeout would never fire, so the plugin's error instead. Checked here, as they're saved: with
// `isolate: false` the setup file runs again before each test file, the last file's fakes still on.
// Not seen: another library's fakes (sinon's own), and what runs before any setup file (an
// environment's `setup` can't use `vi`; a preload).
import { currentTimers } from "@lotun/cucumber-runtime";
import { vi } from "vitest";
import { pluginError } from "../../utils/errors.ts";

if (vi.isFakeTimers()) {
  throw pluginError(
    "timers faked before the plugin's setup file: a step's own timeout can't fire",
  );
}

export const realTimers = currentTimers();
