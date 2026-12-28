// The pages of the two sites (`components/site.tsx`), read from `content/`: the docs', and the
// developers' in `content/developers/`. Each has its own menu, made of its folders' `meta.ts`. Runs
// as Next builds.
import { type LoaderPlugin, loader } from "fumadocs-core/source";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineDocs } from "fumadocs-mdx/macro";
import { z } from "zod";

/** A page's front matter: Fumadocs' (`title`, `description`), and its name in the menu, if another. */
const schema = pageSchema.extend({ menu: z.string().optional() });

const docs = defineDocs({
  dir: "content",
  docs: { files: ["**/*.mdx", "!developers/**"], schema },
  meta: { files: ["**/meta.ts", "!developers/**"], schema: metaSchema },
});

const developers = defineDocs({
  dir: "content/developers",
  docs: { files: ["**/*.mdx"], schema },
  meta: { files: ["**/meta.ts"], schema: metaSchema },
});

/** Names a page in the menu by its `menu`. */
const menuNames: LoaderPlugin = {
  transformPageTree: {
    file(node, file) {
      const data = file === undefined ? {} : this.storage.read(file)?.data;
      return data && "menu" in data && typeof data.menu === "string"
        ? { ...node, name: data.menu }
        : node;
    },
  },
};

export const sources = {
  docs: loader(docs.toFumadocsSource(), { baseUrl: "/", plugins: [menuNames] }),
  developers: loader(developers.toFumadocsSource(), {
    baseUrl: "/developers",
    plugins: [menuNames],
  }),
};

export type Site = keyof typeof sources;

/** A page's Markdown, as `app/markdown/` publishes it: its address, without the base path. */
export const markdownPath = (site: Site, page: { path: string }) =>
  `/markdown/${site}/${page.path.replace(/\.mdx$/, ".md")}`;
