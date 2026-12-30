import { interfaceMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { Appearance } from "@/components/appearance";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import "./desk.css";
import "./appearance.css";
import "./journey.css";
import type { ReactNode } from "react";

export async function generateMetadata() {
  return { metadataBase: new URL(process.env.APP_BASE_URL!), ...(await interfaceMetadata("/")) };
}
export default async function Layout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const language = jar.get("rove-language")?.value === "en" ? "en" : "fr";
  const dark = jar.get("rove-theme")?.value === "dark";
  return (
    <html lang={language} data-appearance={dark ? "dark" : "light"}>
      <body>
        <Appearance initialLanguage={language} initialDark={dark}>
          {children}
        </Appearance>
      </body>
    </html>
  );
}
