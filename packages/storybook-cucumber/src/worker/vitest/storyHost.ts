// Story tests' host: the plugin's browser mode host (its warning too), and the Storybook steps'
// placeholders aliases of `{string}` (node and browser mode define none). Story tests' page only
// (browser mode's host reads Vitest's).
import { type Host, browserHost } from "@lotun/vitest-cucumber/internal/worker";
import { storybookParameterTypes } from "../../utils/storybookPlaceholders.ts";

export const storyHost: Host = {
  ...browserHost,
  environment: {
    ...browserHost.environment,
    parameterTypes: storybookParameterTypes,
  },
};
