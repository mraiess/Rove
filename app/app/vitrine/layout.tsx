import { interfaceMetadata } from "@/lib/metadata";
import type { ReactNode } from "react";
export async function generateMetadata() {
  return interfaceMetadata("/app/vitrine");
}
export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
