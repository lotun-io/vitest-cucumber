import type { ReactNode } from "react";
import { SiteLayout } from "../../components/site";

export const metadata = {
  title: {
    default: "vitest-cucumber developers",
    template: "%s – vitest-cucumber developers",
  },
  description: "How vitest-cucumber works inside, and how to work on it",
};

export default function DevelopersLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <SiteLayout site="developers">{children}</SiteLayout>;
}
