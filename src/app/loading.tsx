export default function Loading() {
  return (
    <main
      id="contenu"
      aria-busy="true"
      className="mx-auto max-w-7xl space-y-6 px-5 py-16"
    >
      <div className="h-12 w-1/2 animate-pulse rounded-xl bg-muted" />
      <div className="h-72 animate-pulse rounded-3xl bg-muted" />
      <p role="status" className="text-sm text-muted-foreground">
        Chargement d’Atoutprix…
      </p>
    </main>
  );
}
