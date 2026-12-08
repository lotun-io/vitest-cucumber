// Browser mode's feature runtime, which a feature module imports (`../../core/feature/featureModule.ts`):
// every host's (`../vitest/feature.ts`) on the page's (`./host.ts`). Browser-safe.
import { featureRuntime } from "../vitest/feature.ts";
import { browserHost } from "./host.ts";

export const feature = featureRuntime(browserHost);
