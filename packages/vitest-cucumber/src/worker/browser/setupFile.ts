// The plugin's setup file in browser mode, first in the project's `setupFiles`
// (`../../core/browserMode.ts`): the real timers saved before the project's own setup files run
// (`../vitest/realTimers.ts`), Vitest's runner kept as it runs a file
// (`../vitest/vitestRunner.ts`). The page asks for it by its path: the plugin's folder is served
// (`../../core/browser/servedOwnFiles.ts`). Browser-safe.
import "../vitest/realTimers.ts";
import { keepVitestRunner } from "../vitest/vitestRunner.ts";

keepVitestRunner();
