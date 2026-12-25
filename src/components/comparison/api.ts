const TIMEOUT = 15_000;

/** Lecture JSON avec délai maximal et messages affichables, y compris hors ligne. */
export async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const request = new AbortController();
  const cancel = () => request.abort();
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel);
  const timer = setTimeout(cancel, TIMEOUT);
  try {
    const response = await fetch(url, { signal: request.signal });
    const data = await response.json().catch(() => null);
    if (!response.ok || data === null)
      throw new ApiError(
        data?.error ??
          "Le service est temporairement indisponible. Réessayez dans un instant.",
      );
    return data as T;
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error;
    throw new ApiError(
      request.signal.aborted
        ? "Le service met trop de temps à répondre. Réessayez."
        : "Connexion impossible. Vérifiez votre réseau puis réessayez.",
    );
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
class ApiError extends Error {}
export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "Une erreur est survenue.";
