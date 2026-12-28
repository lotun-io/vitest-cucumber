import { getPageMap } from "nextra/page-map";
import type { ReactNode } from "react";
import { DEVELOPERS, SiteLayout } from "../../components/site";

export const metadata = {
  title: {
    default: "vitest-cucumber developers",
    template: "%s – vitest-cucumber developers",
  },
  description: "How vitest-cucumber works inside, and how to work on it",
};

export default async function DevelopersLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <SiteLayout site={DEVELOPERS} pageMap={await getPageMap(`/${DEVELOPERS}`)}>
      {children}
    </SiteLayout>
  );
}
