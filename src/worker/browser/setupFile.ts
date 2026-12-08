// The plugin's setup file in browser mode, first in the project's `setupFiles`
// (`../../core/browserPlugin.ts`): the real timers saved before the project's own setup files run
// (`../vitest/realTimers.ts`). The page asks for it by its path: the plugin's folder is served
// (`../../core/browser/servedOwnFiles.ts`). Browser-safe.
import "../vitest/realTimers.ts";
