import Link from "next/link";
export default function Verification() {
  return (
    <main id="contenu" className="mx-auto max-w-lg px-5 py-24">
      <h1 className="text-3xl font-bold">Consultez votre messagerie</h1>
      <p className="mt-4 leading-7">
        Votre lien de connexion est valable 15 minutes. Pensez à vérifier vos
        courriers indésirables.
      </p>
      <Link href="/" className="mt-6 inline-block text-primary underline">
        Revenir à l’accueil
      </Link>
    </main>
  );
}
