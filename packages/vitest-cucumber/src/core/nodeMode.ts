// Node mode (a project without browser mode): the plugin's (`./plugin/createPlugin.ts`), its feature
// files' tests run in the Vitest worker (`../worker/node/feature.ts`). Main only.
import type { PluginMode } from "./plugin/createPlugin.ts";
import { ownModule } from "./utils/ownModule.ts";

export const nodeMode: PluginMode = {
  runtime: ownModule("worker/node/feature"),
  setupFile: ownModule("worker/node/setupFile"),
};
