// The 404 page, with the docs' layout: it's outside both sites' (`next.config.mjs`' `globalNotFound`).
import {
  DocsBody,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/layouts/notebook/page";
import Link from "next/link";
import DocsLayout from "./(docs)/layout";

export const metadata = { title: "Not found – vitest-cucumber" };

export default function NotFound() {
  return (
    <DocsLayout>
      <DocsPage>
        <DocsTitle>The page is not found</DocsTitle>
        <DocsBody>
          <Link href="/">To the docs</Link>
        </DocsBody>
      </DocsPage>
    </DocsLayout>
  );
}
