import { interfaceMetadata } from "@/lib/metadata";
import { PublicAccess } from "@/components/public/auth";
export async function generateMetadata() {
  return interfaceMetadata("/login");
}
export default function Page() {
  return <PublicAccess start="login" />;
}
