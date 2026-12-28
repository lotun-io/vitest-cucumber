// How Fumadocs compiles the pages: its own preset, and `mermaid` code blocks as diagrams
// (`components/mermaid.tsx`). Runs as Next builds.
import { remarkMdxMermaid } from "fumadocs-core/mdx-plugins/remark-mdx-mermaid";
import { defineConfig } from "fumadocs-mdx/config";

export default defineConfig({
  mdxOptions: { remarkPlugins: [remarkMdxMermaid] },
});
