import { Anchor, Head } from "nextra/components";
import { getPageMap } from "nextra/page-map";
import { Footer, Layout, Navbar } from "nextra-theme-docs";
import "nextra-theme-docs/style.css";
import type { ReactNode } from "react";
import { Logo } from "../components/logo";
import { storybookUrl } from "../components/storybook-url";

export const metadata = {
  title: {
    default: "vitest-cucumber",
    template: "%s – vitest-cucumber",
  },
  description: "Vitest plugin for Cucumber",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <Head />
      <body>
        <Layout
          navbar={
            <Navbar
              logo={<Logo />}
              projectLink="https://github.com/lotun-io/vitest-cucumber"
              chatLink="https://discord.gg/dfJUkmEtAP"
            >
              {/* The Storybook example, published with the docs (`pnpm docs:storybook`): an app of
                  its own, in a new tab (a full address: `../components/storybook-url.ts`). */}
              <Anchor
                href={storybookUrl}
                className="x:text-sm x:whitespace-nowrap x:text-gray-600 x:hover:text-black x:dark:text-gray-400 x:dark:hover:text-gray-200"
              >
                Storybook
              </Anchor>
            </Navbar>
          }
          pageMap={await getPageMap()}
          docsRepositoryBase="https://github.com/lotun-io/vitest-cucumber/tree/main/docs"
          footer={<Footer>MIT {new Date().getFullYear()} © Lotun</Footer>}
        >
          {children}
        </Layout>
      </body>
    </html>
  );
}
