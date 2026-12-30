import { interfaceMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { localDemo } from "@/lib/auth";
import { Showroom } from "@/components/public/rove";

export async function generateMetadata() {
  const { title, description } = await interfaceMetadata("/");
  const images = [{ url: "/rove-social.jpg", width: 1200, height: 630, alt: "Rove" }];
  return {
    alternates: { canonical: "/" },
    openGraph: { title, description, url: "/", images, type: "website" as const },
    twitter: { card: "summary_large_image" as const, title, description, images },
  };
}
export default async function Page() {
  const connected = (await cookies()).has("rove-desk");
  return <Showroom demo={localDemo()} connected={connected} />;
}
