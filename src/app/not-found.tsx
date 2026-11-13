import Link from "next/link";
export default function NotFound() {
  return (
    <main id="contenu" className="mx-auto max-w-lg px-5 py-24">
      <h1 className="text-3xl font-bold">Page introuvable</h1>
      <Link className="mt-5 inline-block text-primary underline" href="/">
        Revenir à l’accueil
      </Link>
    </main>
  );
}
