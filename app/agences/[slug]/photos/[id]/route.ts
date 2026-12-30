import { transaction } from "@/lib/db";
import { readCatalogueImage } from "@/lib/publication";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params;
  const jpeg = await transaction((db) => readCatalogueImage(db, id, slug));
  return new Response(jpeg ? new Uint8Array(jpeg) : null, {
    status: jpeg ? 200 : 404,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
