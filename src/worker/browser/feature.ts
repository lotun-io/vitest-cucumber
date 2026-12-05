// Browser mode's feature runtime, which a feature module imports (`../../core/feature/featureModule.ts`):
// every host's (`../platform/feature.ts`) on the page's (`./host.ts`). Page-safe.
import { featureRuntime } from "../platform/feature.ts";
import { pageHost } from "./host.ts";

export const feature = featureRuntime(pageHost);
