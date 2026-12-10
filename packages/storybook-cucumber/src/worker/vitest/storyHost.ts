// Story tests' host: the plugin's browser mode host, each step's code a step of the running story
// (`../story.ts`'s `aroundStep`, the runtime's `aroundTestStep`), and the Storybook steps'
// placeholders aliases of `{string}` (node and browser mode define none). Story tests' page only
// (browser mode's host reads Vitest's).
import { type Host, browserHost } from "@lotun/vitest-cucumber/internal/worker";
import { storybookParameterTypes } from "../../utils/storybookPlaceholders.ts";
import { aroundStep } from "../story.ts";

export const storyHost: Host = {
  ...browserHost,
  environment: {
    ...browserHost.environment,
    aroundTestStep: aroundStep,
    parameterTypes: storybookParameterTypes,
  },
};
