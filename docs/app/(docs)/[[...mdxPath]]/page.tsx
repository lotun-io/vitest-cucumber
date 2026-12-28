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
  return (await everyPage()).filter(({ mdxPath }) => mdxPath[0] !== DEVELOPERS);
}

export async function generateMetadata({ params }: PageProps) {
  return (await importPage((await params).mdxPath)).metadata;
}

export default async function Page(props: PageProps) {
  const { mdxPath } = await props.params;
  return <SitePage site="docs" path={mdxPath} props={props} />;
}
