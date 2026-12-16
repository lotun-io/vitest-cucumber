// The Storybook steps: the feature's stories file (in its Background), and each scenario's story
// (rendered before its steps, or unmounted: a step mounts it), each in quotes in the feature. Their
// code does nothing: the addon reads their expressions, with its placeholders (`world.ts` extends
// the support with them), to link each scenario to its story before anything runs.
import { Given } from "@lotun/vitest-cucumber";

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});
Given("the unmounted {storybook:storyUnmounted} story", () => {});
