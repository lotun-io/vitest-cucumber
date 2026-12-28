// The 404 page, with the docs' layout: it's outside both sites' (`next.config.mjs`' `globalNotFound`).
import { NotFoundPage } from "nextra-theme-docs";
import DocsLayout from "./(docs)/layout";

export const metadata = { title: "Not found – vitest-cucumber" };

export default function NotFound() {
  return (
    <DocsLayout>
      <NotFoundPage content="Submit an issue" labels="broken-link">
        <h1>The page is not found</h1>
      </NotFoundPage>
    </DocsLayout>
  );
}
