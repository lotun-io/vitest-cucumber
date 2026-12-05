// What differs between the hosts a feature file's tests run in (node mode's Vitest worker:
// `../node/host.ts`; browser mode's page: `../browser/host.ts`): the runtime's settings, how the
// support code is imported, the data tables' classes, how a call's place is read. Everything else
// (the feature's tests, the worker fixture, the outcome, the errors) is the same:
// `./feature.ts`, `./workerFixture.ts`. Anywhere.
import type { DataTables, RuntimeEnvironment } from "@lotun/cucumber-runtime";
import type { Feature } from "../../types/feature.ts";
import type { Locate } from "./locate.ts";

export interface Host {
  /** The runtime's settings (its scope, timers, timeouts). */
  environment: RuntimeEnvironment;
  /** Imports the support code (`importSupport`, the feature module's), a recording running. */
  loadSupport: (
    feature: Feature,
    importSupport: () => Promise<void>,
  ) => Promise<void>;
  /** The data tables' classes by convention, beyond the runtime's own. */
  dataTables: (feature: Feature) => Promise<DataTables>;
  /** Where the recorded calls were made (`cwd`: the project's root, their `uri`s from it). */
  locate: (cwd: string) => Locate;
}
