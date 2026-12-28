import { siteRoute } from "../../../components/site";

const { generateStaticParams, generateMetadata, Page } =
  siteRoute("developers");

// An address that's no page is the 404 page in `next dev` too, not an error.
export const dynamicParams = false;
export { generateMetadata, generateStaticParams };
export default Page;
