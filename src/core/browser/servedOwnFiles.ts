// The plugin's own files, served to a page wherever the plugin is: its folders (`./pagePackages.ts`:
// the plugin's, an extension's) added to Vite's `server.fs.allow`, after Vite resolved it (its
// default, the workspace's root, kept: setting `allow` in a config would replace it). Vitest asks
// for a setup file by its path, which Vite serves only inside `allow`: the plugin's setup file
// (`../../worker/browser/setupFile.ts`) is outside it where the plugin isn't in the project's
// workspace (linked from elsewhere, or a monorepo package's own workspace without it). The plugin's
// other browser modules are imported by modules Vite transformed, which it serves wherever they
// are. Main only.

/** Adds each of `folders` (with `/`) to a resolved config's `server.fs.allow` (once). */
export const serveFolders = (
  config: { server: { fs: { allow: string[] } } },
  folders: readonly string[],
) => {
  for (const folder of folders) {
    if (!config.server.fs.allow.includes(folder)) {
      config.server.fs.allow.push(folder);
    }
  }
};
