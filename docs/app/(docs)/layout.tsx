import type { ReactNode } from "react";
import { SiteLayout } from "../../components/site";

export const metadata = {
  title: {
    default: "vitest-cucumber",
    template: "%s – vitest-cucumber",
  },
  description: "Vitest plugin for Cucumber",
};

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <SiteLayout site="docs">{children}</SiteLayout>;
}
