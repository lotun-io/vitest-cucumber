import { importPage } from "nextra/pages";
import {
  DEVELOPERS,
  everyPage,
  type PageProps,
  SitePage,
} from "../../../components/site";

// An address that's no page is the 404 page in `next dev` too, not an error.
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await everyPage())
    .filter(({ mdxPath }) => mdxPath[0] === DEVELOPERS)
    .map(({ mdxPath }) => ({ mdxPath: mdxPath.slice(1) }));
}

/** The page's path in `content/`. */
const pathOf = async ({ params }: PageProps) => [
  DEVELOPERS,
  ...((await params).mdxPath ?? []),
];

export async function generateMetadata(props: PageProps) {
  return (await importPage(await pathOf(props))).metadata;
}

export default async function Page(props: PageProps) {
  return (
    <SitePage site={DEVELOPERS} path={await pathOf(props)} props={props} />
  );
}
