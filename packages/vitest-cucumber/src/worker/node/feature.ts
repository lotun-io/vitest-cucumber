// Node mode's feature runtime, which a feature module imports (`../../core/feature/featureModule.ts`):
// every host's (`../vitest/feature.ts`) on the Vitest worker's (`./host.ts`). Node mode only.
import { featureRuntime } from "../vitest/feature.ts";
import { nodeHost } from "./host.ts";

export const feature = featureRuntime(nodeHost);
