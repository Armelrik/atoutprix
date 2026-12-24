import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Espaces privés : non indexables (ils renvoient aussi noindex).
      disallow: [
        "/admin",
        "/api/",
        "/compte",
        "/commandes",
        "/fournisseur",
        "/commander",
        "/entreprise",
        "/connexion",
        "/demo",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
