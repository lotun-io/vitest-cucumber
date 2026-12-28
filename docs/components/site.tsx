// The two sites of one build: the docs, and the developers' (`/developers`, how the packages work
// inside), each with its own menu, title and search. Each is a root layout of its own (`app/(docs)/`,
// `app/developers/`), so going from one to the other loads the page again. Their pages are
// `lib/source.ts`'s, their look Fumadocs'.
import { DocsLayout } from "fumadocs-ui/layouts/notebook";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
} from "fumadocs-ui/layouts/notebook/page";
import "fumadocs-ui/style.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { markdownPath, type Site, sources } from "../lib/source";
import { DiscordIcon, Logo } from "./logo";
import { mdxComponents } from "./mdx";
import { SiteProvider } from "./search";
import "./site.css";

const repository = "https://github.com/lotun-io/vitest-cucumber";

const sites = {
  docs: {
    name: "vitest-cucumber",
    home: "/",
    content: "docs/content",
    otherSite: { text: "Developers docs", url: "/developers" },
  },
  developers: {
    name: "vitest-cucumber - developers",
    home: "/developers",
    content: "docs/content/developers",
    otherSite: { text: "Docs", url: "/" },
  },
};

export function SiteLayout({
  site,
  children,
}: {
  site: Site;
  children: ReactNode;
}) {
  const { name, home, otherSite } = sites[site];
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body>
        <SiteProvider site={site}>
          <DocsLayout
            tree={sources[site].getPageTree()}
            nav={{ title: <Logo name={name} />, url: home, mode: "top" }}
            links={[
              { ...otherSite, active: "none" },
              {
                type: "icon",
                text: "Discord",
                label: "Discord",
                icon: <DiscordIcon />,
                url: "https://discord.gg/dfJUkmEtAP",
                external: true,
              },
            ]}
            githubUrl={repository}
            themeSwitch={{ mode: "light-dark-system" }}
          >
            {children}
          </DocsLayout>
        </SiteProvider>
      </body>
    </html>
  );
}

type PageProps = { params: Promise<{ slug?: string[] }> };

/** What the route of `site`'s pages exports (`[[...slug]]/page.tsx`). */
export const siteRoute = (site: Site) => {
  const source = sources[site];
  const pageOf = async ({ params }: PageProps) =>
    source.getPage((await params).slug) ?? notFound();
  return {
    generateStaticParams: () => source.generateParams(),
    generateMetadata: async (props: PageProps): Promise<Metadata> => {
      const { title, description } = (await pageOf(props)).data;
      return { title, description };
    },
    Page: async (props: PageProps) => {
      const page = await pageOf(props);
      const { title, description } = page.data;
      const { body: Content, toc } = await page.data.load();
      // Pagefind's index: the title and the text of each page, marked as this site's.
      return (
        <DocsPage
          toc={toc}
          // Under the previous and the next page.
          footer={{
            children: (
              <div className="page-links">
                <EditOnGitHub
                  href={`${repository}/blob/main/${sites[site].content}/${page.path}`}
                />
                <a
                  href={`${repository}/issues/new?title=${encodeURIComponent(`Feedback for “${title}”`)}&labels=feedback`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Question? Give us feedback
                </a>
                <span>MIT {new Date().getFullYear()} © Lotun</span>
              </div>
            ),
          }}
        >
          <div className="page-title">
            <DocsTitle data-pagefind-body="" data-pagefind-meta="title">
              {title}
            </DocsTitle>
            <MarkdownCopyButton markdownUrl={markdownPath(site, page)} />
          </div>
          <DocsDescription>{description}</DocsDescription>
          <DocsBody data-pagefind-body="" data-pagefind-filter={`site:${site}`}>
            <Content components={mdxComponents} />
          </DocsBody>
        </DocsPage>
      );
    },
  };
};
