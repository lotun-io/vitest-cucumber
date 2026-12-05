// The plugin's setup file in browser mode, first in the project's `setupFiles`
// (`../../core/browserPlugin.ts`): the real timers saved before the project's own setup files run
// (`../platform/realTimers.ts`). The page asks for it by its path: the plugin's folder is served
// (`../../core/browser/servedOwnFiles.ts`). Page-safe.
import "../platform/realTimers.ts";
