// The plugin's setup file, first in the project's `setupFiles` (`../../core/nodePlugin.ts`): saves
// the real timers before the project's own setup files run (`./realTimers.ts`).
import "./realTimers.ts";
