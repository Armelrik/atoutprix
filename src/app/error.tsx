"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="contenu" className="mx-auto max-w-lg px-5 py-24">
      <h1 className="text-2xl font-bold">
        Le service est momentanément indisponible
      </h1>
      <p className="my-5 text-sm">
        Nous ne pouvons pas afficher cette page pour le moment.
      </p>
      <Button onClick={reset}>Réessayer</Button>
    </main>
  );
}
