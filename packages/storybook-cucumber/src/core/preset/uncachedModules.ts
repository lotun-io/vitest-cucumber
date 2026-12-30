// Keeps the page's two modules that change, the support module and the features map
// (`./placeholder.ts`), out of the browser's cache in `storybook dev`. For Vite 6 only (number 61 in
// the docs' issues.mdx): it adds the importer's version (`?v=…`) to their address, as the addon's
// files import them by a relative path, and serves an address with one as `immutable`: a page would
// keep the old module for good. Without the version Vite serves them as `no-cache`. Vite 7 and 8
// never add it, so nothing is changed there. To drop with Vite 6. Main only.
import type { Connect } from "vite";
import { featuresMapId, previewSupportId } from "../../utils/names.ts";

/** The two modules' addresses, as Vite writes a virtual module's id (`\0`) in one. */
const addresses = [previewSupportId, featuresMapId].map(
  (id) => `/@id/${id.replace("\0", "__x00__")}`,
);

/** The dev server's middleware, before Vite's own: a request for one of the two loses its version. */
export const uncachedModules: Connect.NextHandleFunction = (
  request,
  _response,
  next,
) => {
  const address = request.url ?? "";
  // Only these two are parsed: `URL` throws on an address that isn't one (`//`).
  if (addresses.some((module) => address.startsWith(`${module}?`))) {
    const url = new URL(address, "http://localhost");
    url.searchParams.delete("v");
    request.url = `${url.pathname}${url.search}`;
  }
  next();
};
