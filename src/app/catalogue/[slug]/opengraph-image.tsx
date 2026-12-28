import { shareImage, shareSize } from "@/lib/share-image";
import { getPublicProduct } from "@/server/services/public-catalog";
export const dynamic = "force-dynamic";
export const alt = "Produit du catalogue Atoutprix";
export const size = shareSize;
export const contentType = "image/png";
export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const product = await getPublicProduct(
    decodeURIComponent((await params).slug),
  );
  if (!product) return new Response(null, { status: 404 });
  return shareImage({
    title: product.title,
    details:
      product.specs
        .slice(0, 5)
        .map((s) => s.value)
        .join(" · ") || product.categoryLabel,
  });
}
