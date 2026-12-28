// The two sites of one build: the docs, and the developers' (`/developers`, how the packages work
// inside), each with its own menu, title and search. Each is a root layout of its own (`app/(docs)/`,
// `app/developers/`), so going from one to the other loads the page again. One search index holds both
// (Pagefind's): each page says which site it's in, and each site's search asks for its own pages.
import type { PageMapItem } from "nextra";
import { Footer, Layout, Navbar } from "nextra-theme-docs";
import "nextra-theme-docs/style.css";
import { Head, Search } from "nextra/components";
import { generateStaticParamsFor, importPage } from "nextra/pages";
import type { ReactNode } from "react";
import { useMDXComponents as getMDXComponents } from "../mdx-components";
import { Logo } from "./logo";

/** The developers' pages: their folder in `content/`, and their address. */
export const DEVELOPERS = "developers";

export type Site = "docs" | typeof DEVELOPERS;

const sites = {
  docs: { name: "vitest-cucumber", home: "/", search: "Search documentation…" },
  [DEVELOPERS]: {
    name: "vitest-cucumber - developers",
    home: `/${DEVELOPERS}`,
    search: "Search developers…",
  },
};

export function SiteLayout({
  site,
  pageMap,
  children,
}: {
  site: Site;
  pageMap: PageMapItem[];
  children: ReactNode;
}) {
  const { name, home, search } = sites[site];
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <Head />
      <body>
        <Layout
          navbar={
            <Navbar
              logo={<Logo name={name} />}
              logoLink={home}
              projectLink="https://github.com/lotun-io/vitest-cucumber"
              chatLink="https://discord.gg/dfJUkmEtAP"
            />
          }
          search={
            <Search
              placeholder={search}
              searchOptions={{ filters: { site } }}
            />
          }
          pageMap={pageMap}
          docsRepositoryBase="https://github.com/lotun-io/vitest-cucumber/tree/main/docs"
          footer={<Footer>MIT {new Date().getFullYear()} © Lotun</Footer>}
        >
          {children}
        </Layout>
      </body>
    </html>
  );
}

/** Every page's path in `content/`, of both sites. */
export const everyPage = generateStaticParamsFor("mdxPath") as () => Promise<
  { mdxPath: string[] }[]
>;

export type PageProps = { params: Promise<{ mdxPath?: string[] }> };

const Wrapper = getMDXComponents().wrapper;

/** The page at `path` in `content/`, marked as `site`'s for the search. */
export async function SitePage({
  site,
  path,
  props,
}: {
  site: Site;
  path: string[] | undefined;
  props: PageProps;
}) {
  const {
    default: MDXContent,
    toc,
    metadata,
    sourceCode,
  } = await importPage(path);
  return (
    <Wrapper toc={toc} metadata={metadata} sourceCode={sourceCode}>
      <span data-pagefind-filter={`site:${site}`} />
      <MDXContent {...props} params={await props.params} />
    </Wrapper>
  );
}
