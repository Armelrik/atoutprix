import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { listPublicProductSlugs } from "@/server/services/public-catalog";
// Régénéré au plus toutes les heures ; le catalogue évolue par lots publiés.
export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/catalogue"), changeFrequency: "daily", priority: 0.8 },
    {
      url: absoluteUrl("/comparaison"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/devenir-fournisseur"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];
  let products: { slug: string; createdAt: Date }[] = [];
  try {
    products = await listPublicProductSlugs();
  } catch (error) {
    // Base indisponible au build : plan minimal plutôt qu'un échec de déploiement.
    console.error(
      JSON.stringify({
        event: "atoutprix.sitemap_degraded",
        kind: error instanceof Error ? error.name : typeof error,
      }),
    );
  }
  return [
    ...pages,
    ...products.map((p) => ({
      url: absoluteUrl(`/catalogue/${encodeURIComponent(p.slug)}`),
      lastModified: p.createdAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
