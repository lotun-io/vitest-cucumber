// The plugin's version, its `package.json`'s: the build makes a module of that file
// (`dist/package.json.mjs`), so a published copy has the version it was built with. Anywhere.
import packageJson from "../../package.json" with { type: "json" };

/** The version of this copy of the plugin. */
export const { version } = packageJson;
