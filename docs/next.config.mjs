import nextra from "nextra";

// Search: Pagefind's index, built after `next build` (package.json's `postbuild`).
const withNextra = nextra({});

export default withNextra({
  // A static site for GitHub Pages, served at lotun-io.github.io/vitest-cucumber/.
  output: "export",
  // The two sites are two root layouts (`components/site.tsx`): a 404 page has neither.
  experimental: { globalNotFound: true },
  basePath: "/vitest-cucumber",
  images: { unoptimized: true },
  // `docs:dev` alone: `localhost:3000/` opens the site. A static export has no redirects, which Next
  // warns of as it starts.
  ...(process.env.NODE_ENV === "development" && {
    redirects: async () => [
      {
        source: "/",
        destination: "/vitest-cucumber",
        basePath: false,
        permanent: false,
      },
    ],
  }),
});
