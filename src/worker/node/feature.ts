// Node mode's feature runtime, which a feature module imports (`../../core/feature/featureModule.ts`):
// every host's (`../platform/feature.ts`) on the Vitest worker's (`./host.ts`).
import { featureRuntime } from "../platform/feature.ts";
import { nodeHost } from "./host.ts";

export const feature = featureRuntime(nodeHost);
