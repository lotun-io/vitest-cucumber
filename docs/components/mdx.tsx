// What a page can use without importing it: Fumadocs' components, and ours.
import Link from "fumadocs-core/link";
import { File, Files, Folder } from "fumadocs-ui/components/files";
import { Tab, Tabs } from "fumadocs-ui/components/tabs";
import defaultComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { ComponentProps, ReactNode } from "react";
import { Mermaid } from "./mermaid";

/** Numbered steps: each `###` in it is one (`site.css`). */
const Steps = ({ children }: { children: ReactNode }) => (
  <div className="steps">{children}</div>
);

/**
 * A heading that links to itself. Not Fumadocs': its button has a hidden label, which Pagefind takes
 * for a part of the heading's name.
 */
const heading = (Tag: "h2" | "h3" | "h4" | "h5" | "h6") =>
  function Heading({ id, children, ...props }: ComponentProps<"h2">) {
    return (
      <Tag {...props} id={id} className="heading">
        {id === undefined ? (
          children
        ) : (
          <a data-card="" href={`#${id}`}>
            {children}
          </a>
        )}
      </Tag>
    );
  };

export const mdxComponents = {
  ...defaultComponents,
  h2: heading("h2"),
  h3: heading("h3"),
  h4: heading("h4"),
  h5: heading("h5"),
  h6: heading("h6"),
  File,
  Files,
  Folder,
  Link,
  Mermaid,
  Steps,
  Tab,
  Tabs,
} satisfies MDXComponents;
