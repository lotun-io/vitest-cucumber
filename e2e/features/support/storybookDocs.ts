// Reads the docs pages of a Storybook preview (a build's, a dev server's: `./storybookPreview.ts`,
// `./storybookDev.ts`): each docs entry of its index, its features as the addon's `<Features />`
// draws them (`packages/storybook-cucumber/src/worker/blocks/features.ts`): every code block in the
// addon's Gherkin language (`language-lotun-gherkin`), its text with each highlight written
// `{<class>:<text>}` (Prism's token classes but `token`: `{keyword:Feature}`, `{type tag:@ui}`), and
// their heading (the block's `title`: the heading right before the first feature, if any). Read
// from the preview's page alone (`iframe.html`, `viewMode=docs`), once its `docsRendered` event
// came, in `storybook dev` it got every `update` message Vite sent since its last read (the
// preset counts them, `../../utils/storybookDevSeen.ts`; the preview says it handled each,
// `storyHotUpdated`), and its features held still (`quietTime`).
// The pages are kept until `close` (`storybook dev`: a case's pages across its saves), each read
// telling whether its page loaded again since it was opened or last read (the addon's hot update
// never reloads it, nor a dependency Vite finds only as the page first imports it).
import { setTimeout as sleep } from "node:timers/promises";
import {
  eventsOf,
  openPreviewPage,
  type PreviewPage,
  takeRead,
  updatesHandled,
  updatesSince,
} from "./storybookPage.ts";
import { previewBrowser, type StoryIndex } from "./storybookPreview.ts";

/** A docs page's features. */
export interface DocsResult {
  /** Their heading's text, `undefined` without one. */
  heading: string | undefined;
  /** Each feature's Gherkin as drawn, its highlights `{<class>:<text>}`, in the page's order. */
  features: string[];
  /** Whether the page loaded again since it was opened or last read. */
  reloaded: boolean;
}

/** How long a docs page may take to render. */
const renderTimeout = 15_000;

/** How long the features must hold still before they're taken. */
const quietTime = 1_000;

/** How long they may take to hold still. */
const settleTimeout = 15_000;

/** How often they're read while they settle. */
const pollInterval = 150;

/** The docs entries of `index`, in its order. */
export const docsPagesOf = ({ entries }: StoryIndex): string[] =>
  Object.values(entries)
    .filter(({ type }) => type === "docs")
    .map(({ id }) => id);

/** A node of the page, what the reader reads of it (the e2e's types have no DOM). */
interface PageNode {
  nodeType: number;
  textContent: string | null;
  childNodes: ArrayLike<PageNode>;
}

/** An element of the page, what the reader reads of it. */
interface PageElement extends PageNode {
  classList: Iterable<string> & { contains: (name: string) => boolean };
  querySelector: (selector: string) => PageElement | null;
  querySelectorAll: (selector: string) => ArrayLike<PageElement>;
  matches: (selector: string) => boolean;
  contains: (other: PageNode) => boolean;
  closest: (selector: string) => PageElement | null;
  nextElementSibling: PageElement | null;
}

/** A docs page's features as read in its page. */
interface PageFeatures {
  heading: string | undefined;
  features: string[];
}

/**
 * In the page: its features (the code blocks in the addon's Gherkin language), each its text with
 * its highlights, and their heading: the heading whose next element holds the first feature.
 */
const featuresInPage = (): PageFeatures => {
  const elementNode = 1;
  const { document } = globalThis as unknown as {
    document: { body: PageElement } & Pick<PageElement, "querySelector">;
  };
  const root = document.querySelector("#storybook-docs") ?? document.body;
  const blocks = Array.from(root.querySelectorAll("pre")).filter(
    (pre) =>
      pre.matches(".language-lotun-gherkin") ||
      pre.querySelector(".language-lotun-gherkin") !== null ||
      pre.closest(".language-lotun-gherkin") !== null,
  );
  const [first] = blocks;
  const heading = first
    ? Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6")).find(
        (each) => each.nextElementSibling?.contains(first) ?? false,
      )
    : undefined;
  const shown = (node: PageNode): string => {
    if (node.nodeType !== elementNode) {
      return node.textContent ?? "";
    }
    const element = node as PageElement;
    if (element.classList.contains("token")) {
      const kind = [...element.classList]
        .filter((name) => name !== "token")
        .join(" ");
      return `{${kind}:${element.textContent ?? ""}}`;
    }
    return Array.from(element.childNodes).map(shown).join("");
  };
  return {
    heading: heading?.textContent?.trim(),
    features: blocks.map((pre) => shown(pre.querySelector("code") ?? pre)),
  };
};

/**
 * Kept page `kept`'s features once rendered, its `updates` messages since its last read got (or
 * it loaded again), and held still for `quietTime`.
 */
const settledFeatures = async (
  kept: PreviewPage,
  id: string,
  updates: number,
) => {
  const { page } = kept;
  await page.waitForFunction(
    () =>
      (globalThis as unknown as { __events: { type: string }[] }).__events.some(
        ({ type }) => type === "docsRendered",
      ),
    undefined,
    { timeout: renderTimeout, polling: 100 },
  );
  const end = Date.now() + settleTimeout;
  while (!updatesHandled(kept, await eventsOf(page), updates)) {
    if (Date.now() > end) {
      throw new Error(
        `the docs page "${id}" never got the ${String(updates)} update(s) Vite sent it`,
      );
    }
    await sleep(pollInterval);
  }
  let last = await page.evaluate(featuresInPage);
  let since = Date.now();
  while (Date.now() - since < quietTime) {
    if (Date.now() > end) {
      throw new Error(`the docs page "${id}" never held still`);
    }
    await sleep(pollInterval);
    const now = await page.evaluate(featuresInPage);
    if (JSON.stringify(now) !== JSON.stringify(last)) {
      last = now;
      since = Date.now();
    }
  }
  return last;
};

/** Docs pages kept open: each read again in its page, until `close`. */
export const openDocsPages = () => {
  const context = previewBrowser().then((browser) => browser.newContext());
  /** Each page. */
  const pages = new Map<string, PreviewPage>();
  return {
    /**
     * The docs pages `ids` of the preview at `url`, by id, each read once it got the `updates`
     * messages Vite sent so far (a dev server's; none: a build's); `commit` marks what they showed
     * as read (`./storybookPage.ts`' `takeRead`).
     */
    read: async (url: string, ids: readonly string[], updates?: number) => {
      const docs = new Map<string, DocsResult>();
      const commits: (() => void)[] = [];
      for (const id of ids) {
        let kept = pages.get(id);
        if (!kept) {
          kept = await openPreviewPage(
            await context,
            `${url}/iframe.html?id=${id}&viewMode=docs`,
          );
          pages.set(id, kept);
        }
        const { heading, features } = await settledFeatures(
          kept,
          id,
          updatesSince(kept, updates),
        );
        const events = await eventsOf(kept.page);
        const read = await takeRead(kept, events.length, updates);
        docs.set(id, { heading, features, reloaded: read.loads > 0 });
        commits.push(read.commit);
      }
      return {
        docs,
        commit: () => {
          for (const commit of commits) {
            commit();
          }
        },
      };
    },
    close: async () => {
      pages.clear();
      await (await context).close();
    },
  };
};
