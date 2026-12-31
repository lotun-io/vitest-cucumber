// How `pnpm changeset version` writes a changelog (`changelog` in `config.json`): a changeset's text
// as Changesets writes it, but a package of ours that got a new version as one line. Changesets' own
// adds a line per changeset of that package, with nothing in it but a commit's hash. Main only.
import changelog from "@changesets/cli/changelog";

/** @type {import("@changesets/types").ChangelogFunctions} */
export default {
  ...changelog,
  getDependencyReleaseLine: (_changesets, dependencies) =>
    dependencies
      .map(({ name, newVersion }) => `- Uses \`${name}@${newVersion}\``)
      .join("\n"),
};
