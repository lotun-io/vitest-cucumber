# vitest-cucumber

Cucumber feature files as Vitest tests. Three packages in one pnpm workspace, each built on the one
below it:

| Package | Folder | What it is |
|---|---|---|
| `@lotun/storybook-cucumber` | `packages/storybook-cucumber/` | the addon: a scenario is a story |
| `@lotun/vitest-cucumber` | `packages/vitest-cucumber/` | the plugin: a scenario is a Vitest test |
| `@lotun/cucumber-runtime` | `packages/cucumber-runtime/` | the runtime: runs one scenario, anywhere |

## Read before you change something

1. **The comment at the top of the file.** It says what the file does, what it relies on and where
   it runs.
2. **The page about it**, in `docs/content/developers/`. It says how the parts work together, and
   why.

| You work on | Read there |
|---|---|
| anything, the first time | `setup.mdx`, then the package's `index.mdx` and `run.mdx` |
| one topic of a package | its page in `vitest/`, `storybook/` or `runtime/`: `index.mdx` lists them |
| a new idea | the package's `ideas.mdx`, and "Stays as it is" in `open-work.mdx`: it may be turned down already |
| a bug of ours | `open-work.mdx`, the one list |
| a bug of Vitest, Storybook or another tool | `issues.mdx`. The numbers in code comments are from there |
| an update of Vitest, Storybook or Cucumber | `updating.mdx` of `vitest/`, `storybook/` or `runtime/` |
| a bug you can't see through | `debugging.mdx` |
| tests | `repository/tests.mdx`, `repository/e2e.mdx` |
| a dependency, an export, the build | `repository/dependencies.mdx` |
| the docs site | `repository/docs.mdx` |
| a release or a changeset | `repository/releases.mdx` |
| a word you don't know | `words.mdx` |

What users see is in the public docs, `docs/content/` outside `developers/`.

## Write it down in the same change

| What changed | Where it goes |
|---|---|
| what one file does | its first comment |
| how parts work together, a reason, an idea turned down | the developers' page of that topic |
| what a user sees | the public docs, and a changeset |

Each fact is written once: link to it, don't copy it. The pages say how things are now: no dates, no
history, no plans. They are published, so nothing private goes in.

## Commands

```bash
pnpm test --project unit packages/vitest-cucumber/src/core/feature  # some unit tests
pnpm test --project node --project browser   # features/ in two modes
pnpm lint                                    # types, formatting, ESLint
pnpm format
pnpm e2e:generate                            # after a change in e2e/cases/
```

`pnpm test` alone runs everything. It takes minutes and a lot of memory: run the projects your
change can touch, and ask before the whole suite or `--project e2e`. All commands are in
`setup.mdx`.

## Rules

**Code**

- Every source file starts with a comment: what it is, what it relies on, where it runs.
- A file's folder says where it runs: `core/` in the main process, `worker/` in the worker or the
  page. What runs in a page imports no `node:*`. ESLint checks it.
- No function called where it's written (`(async () => …)()`): chain promises.
- A fix is clean: no special case for one test, no hack for a tool's bug without its number in
  `issues.mdx`.
- Never edit files in `node_modules`: it changes them in every project on the machine. Use `pnpm
  patch`.
- What you claim is measured: try it in a small project in `tmp/`, which git ignores.

**API**

- This is a beta: change or remove an API outright. No deprecation, no old name kept, no notice.
- Whatever the user does wrong is an error at their own line, with what to do.

**Tests**

- An e2e test is a case in `e2e/cases/`. The files in `e2e/features/` are generated: never edit
  them.
- `features/fail/` fails on purpose.

**Packages**

- A version that several packages use is in the `catalog` of `pnpm-workspace.yaml`.
- Name a workspace package by its folder: `pnpm -F ./storybook …`.
- Changesets are made with `pnpm changeset add`, never by hand. Every one is `patch` until 1.0.0.
  Those in `.changeset/pre/` are done: `releases.mdx` says when one may still be edited.
