// The preview's support code, for `./index.ts` and `./runtime.ts`. The one file that imports the
// support module (`./supportModule.ts`; ESLint checks it), so in `storybook dev` it accepts the
// module's change, and the page loads again. Vite gives what imports a changed module a new address,
// up to the one that accepts the change: here, so the runtime never gets one, and stays the page's
// only one. The module accepting itself wouldn't do: its importers still get theirs. Browser-safe.
/// <reference types="vite/client" />

/** The page: the package's types have no DOM. */
const page = globalThis as unknown as { location: { reload: () => void } };

/**
 * The preview's support code: none without the preset (story tests). By a dynamic import: with a
 * static one, the addon's own build would write the placeholder's `undefined` in for good.
 */
export const previewSupport = () =>
  import("./supportModule.ts").then(({ support }) => support);

if (import.meta.hot) {
  // No extension: the build renames the file, and leaves this text as it is.
  import.meta.hot.accept("./supportModule", () => {
    page.location.reload();
  });
}
