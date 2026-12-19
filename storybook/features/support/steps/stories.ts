// The Storybook steps of this package's own features (`../../`, `pnpm storybook`): the feature's
// stories file (in its Background), and each scenario's story (rendered before its steps, or
// unmounted: a step mounts it), each in quotes in the feature. Their code does nothing: the addon
// reads their expressions, with its placeholders, to link each scenario to its story before
// anything runs. The placeholders are the addon's extension's (`storybookExtension`), the steps
// the support's own functions, in its file. The root features have none (the repository's links
// transform links them).
import { storybookExtension } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport((sb) => sb.extend(storybookExtension));

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});
Given("the unmounted {storybook:storyUnmounted} story", () => {});
