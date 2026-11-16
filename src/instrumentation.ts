import type { Instrumentation } from "next";

/**
 * Journal structuré des erreurs serveur non gérées, lisible dans les logs Vercel.
 * N'enregistre ni message, ni en-têtes, ni paramètres : ils peuvent contenir
 * des données personnelles, des URL de connexion ou des données fournisseur.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  console.error(
    JSON.stringify({
      event: "atoutprix.request_error",
      kind: error instanceof Error ? error.name : typeof error,
      digest:
        typeof error === "object" && error !== null && "digest" in error
          ? String(error.digest)
          : undefined,
      method: request.method,
      path: request.path.split("?")[0],
      routePath: context.routePath,
      routeType: context.routeType,
      at: new Date().toISOString(),
    }),
  );
};
