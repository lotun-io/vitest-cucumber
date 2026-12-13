# @lotun/cucumber-runtime

Cucumber's runtime, in any JavaScript environment: a port of [cucumber-js](https://github.com/cucumber/cucumber-js)'s runtime on `@cucumber/core`, with no Node.js module in it.

It runs the scenarios of [`@lotun/vitest-cucumber`](https://www.npmjs.com/package/@lotun/vitest-cucumber) in Vitest's workers, in browser pages and in Storybook's preview.

> In development (0.x): its API can change in any release. `@lotun/vitest-cucumber` depends on the exact version it is tested with, so install that package, not this one.

[Documentation](https://lotun-io.github.io/vitest-cucumber/packages/runtime)

## License

MIT
