"use client";
// The search box of a site: Fumadocs' look, Pagefind's results (it ranks better than Fumadocs' own
// search). Pagefind's index is made after a build (`package.json`'s `postbuild`): none in `docs:dev`.
// It holds both sites: each page says which one it's in (`site.tsx`), and each site's search asks for
// its own pages.
import type { SortedResult } from "fumadocs-core/search";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
} from "fumadocs-ui/components/dialog/search";
import type { SharedProps } from "fumadocs-ui/contexts/search";
import { RootProvider } from "fumadocs-ui/provider/next";
import { type ReactNode, useEffect, useState } from "react";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** What we use of Pagefind's module, a file of the published site. */
interface Pagefind {
  options(options: { baseUrl: string }): Promise<void>;
  /** `null`: another search was asked for meanwhile. */
  debouncedSearch(
    words: string,
    options: { filters: { site: string } },
  ): Promise<{ results: { data(): Promise<PagefindPage> }[] } | null>;
}
interface PagefindPage {
  url: string;
  meta: { title: string };
  sub_results: { url: string; title: string; excerpt: string }[];
}

let loading: Promise<Pagefind> | undefined;
const loadPagefind = () => {
  loading ??= import(
    /* turbopackIgnore: true */ `${basePath}/_pagefind/pagefind.js`
  ).then((pagefind: Pagefind) =>
    pagefind.options({ baseUrl: "/" }).then(() => pagefind),
  );
  return loading;
};

/**
 * A result's address as Next's links take it: a page's, not its file's (Pagefind's have no base path
 * already: `baseUrl`).
 */
const linkOf = (url: string) =>
  url.replace(/\.html(?=#|$)/, "").replace(/^\/index(?=#|$)/, "/");

/** An excerpt's text: Pagefind's is HTML, what was found marked. */
const textOf = (excerpt: string) =>
  new DOMParser().parseFromString(excerpt, "text/html").body.textContent;

/** The pages of `site` that have `words`, each with its best headings; `null`: another search runs. */
const searchPages = async (
  words: string,
  site: string,
): Promise<SortedResult[] | null> => {
  const pagefind = await loadPagefind();
  const found = await pagefind.debouncedSearch(words, { filters: { site } });
  if (!found) return null;
  const pages = await Promise.all(
    found.results.slice(0, 8).map((result) => result.data()),
  );
  return pages.flatMap(({ url, meta, sub_results }) => [
    { id: url, type: "page" as const, url: linkOf(url), content: meta.title },
    ...sub_results
      .filter((heading) => heading.url !== url)
      .slice(0, 3)
      .map((heading) => ({
        id: heading.url,
        type: "heading" as const,
        url: linkOf(heading.url),
        content: `${heading.title}: ${textOf(heading.excerpt)}`,
      })),
  ]);
};

const searchOf = (site: string, placeholder: string) =>
  function Search(props: SharedProps) {
    const [search, setSearch] = useState("");
    const [items, setItems] = useState<SortedResult[] | null>(null);
    useEffect(() => {
      if (search === "") {
        setItems(null);
        return;
      }
      searchPages(search, site).then(
        (results) => {
          if (results) setItems(results);
        },
        (error: unknown) => {
          console.error(error);
          setItems([]);
        },
      );
    }, [search]);
    return (
      <SearchDialog search={search} onSearchChange={setSearch} {...props}>
        <SearchDialogOverlay />
        <SearchDialogContent>
          <SearchDialogHeader>
            <SearchDialogIcon />
            <SearchDialogInput placeholder={placeholder} />
            <SearchDialogClose />
          </SearchDialogHeader>
          <SearchDialogList items={items} />
        </SearchDialogContent>
      </SearchDialog>
    );
  };

const searches = {
  docs: searchOf("docs", "Search documentation…"),
  developers: searchOf("developers", "Search developers…"),
};

/** What Fumadocs' layout needs around it, with the search of `site`. */
export function SiteProvider({
  site,
  children,
}: {
  site: keyof typeof searches;
  children: ReactNode;
}) {
  return (
    <RootProvider search={{ SearchDialog: searches[site] }}>
      {children}
    </RootProvider>
  );
}
