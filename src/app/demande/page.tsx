import Link from "next/link";
import { Header } from "@/components/layout/header";
import { databaseConfigured } from "@/lib/db";
import { profiles } from "../demo/data";
import { RequestForm } from "./form";
export const metadata = { title: "Demander un compte" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ profil?: string }>;
}) {
  const { profil } = await searchParams;
  return (
    <>
      <Header />
      <main id="contenu" className="min-h-screen bg-muted px-5 py-12">
        <div className="mx-auto grid max-w-5xl items-start gap-8 md:grid-cols-2">
          <div className="space-y-5">
            <h1 className="text-4xl font-semibold tracking-tight">
              Demander un compte
            </h1>
            <p>
              Choisissez votre profil. Après examen de votre demande, une
              invitation vous permettra de vous connecter par e-mail.
            </p>
            <Link href="/connexion" className="block text-primary underline">
              Déjà inscrit ? Se connecter
            </Link>
            <Link href="/demo" className="cta secondary">
              Lancer la démo
            </Link>
          </div>
          <RequestForm
            initial={profiles.find((p) => p === profil) ?? "Particulier"}
            available={databaseConfigured()}
          />
        </div>
      </main>
    </>
  );
}
