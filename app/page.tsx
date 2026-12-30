import { cookies } from "next/headers";
import { localDemo } from "@/lib/auth";
import { Showroom } from "@/components/public/rove";

export default async function Page() {
  const connected = (await cookies()).has("rove-desk");
  return <Showroom demo={localDemo()} connected={connected} />;
}
