// The plugin's setup file, first in the project's `setupFiles` (`../../core/nodeMode.ts`). With
// `isolate: false` Vitest runs it again before each test file, its imports cached: what it does,
// it does in the modules it imports, once per worker. The real timers saved before the project's
// own setup files run (`../vitest/realTimers.ts`), Vitest's runner kept as it runs a file
// (`../vitest/vitestRunner.ts`). `cucumberCompatibility()` has a setup file of
// its own (`./compatibilitySetup.ts`). Node mode only.
import "../vitest/realTimers.ts";
import { keepVitestRunner } from "../vitest/vitestRunner.ts";

keepVitestRunner();
