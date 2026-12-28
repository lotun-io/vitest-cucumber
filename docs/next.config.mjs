import { createMDX } from "fumadocs-mdx/next";
import path from "node:path";

// Where the site is served: lotun-io.github.io/vitest-cucumber/.
const basePath = "/vitest-cucumber";

// Fumadocs reads the pages (`lib/source.ts`, `source.config.ts`). Search: Pagefind's index, built
// after `next build` (package.json's `postbuild`).
const withMDX = createMDX();

export default withMDX({
  // A static site for GitHub Pages.
  output: "export",
  // The two sites are two root layouts (`components/site.tsx`): a 404 page has neither.
  experimental: { globalNotFound: true },
  basePath,
  // For what isn't a link of Next's: the search's index (`components/search.tsx`).
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  images: { unoptimized: true },
  // The changelogs are the packages' own files, outside this folder.
  turbopack: { root: path.resolve(import.meta.dirname, "..") },
  // `docs:dev` alone: `localhost:3000/` opens the site. A static export has no redirects, which Next
  // warns of as it starts.
  ...(process.env.NODE_ENV === "development" && {
    redirects: async () => [
      {
        source: "/",
        destination: basePath,
        basePath: false,
        permanent: false,
      },
    ],
  }),
});
