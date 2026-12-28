import { getPageMap } from "nextra/page-map";
import type { ReactNode } from "react";
import { DEVELOPERS, SiteLayout } from "../../components/site";

export const metadata = {
  title: {
    default: "vitest-cucumber",
    template: "%s – vitest-cucumber",
  },
  description: "Vitest plugin for Cucumber",
};

export default async function DocsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pageMap = (await getPageMap()).filter(
    (item) => !("children" in item && item.name === DEVELOPERS),
  );
  return (
    <SiteLayout site="docs" pageMap={pageMap}>
      {children}
    </SiteLayout>
  );
}
