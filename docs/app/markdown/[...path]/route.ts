// Each page's Markdown, a file of the export: what its "Copy Markdown" button copies.
import { markdownPath, type Site, sources } from "../../../lib/source";

export const dynamic = "force-static";
export const dynamicParams = false;

/** Every page of both sites, by the address of its Markdown. */
const pages = new Map(
  (Object.keys(sources) as Site[]).flatMap((site) =>
    sources[site]
      .getPages()
      .map((page) => [markdownPath(site, page), page] as const),
  ),
);

export const generateStaticParams = () =>
  [...pages.keys()].map((address) => ({ path: address.split("/").slice(2) }));

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const page = pages.get(`/markdown/${path.join("/")}`);
  if (!page) return new Response("Not found", { status: 404 });
  const text = await page.data.getText("raw");
  // Its title is in the front matter: a heading again, for whoever reads the copy.
  const body = text.replace(/^---\n[\s\S]*?\n---\n+/, "");
  return new Response(`# ${page.data.title}\n\n${body}`);
}
