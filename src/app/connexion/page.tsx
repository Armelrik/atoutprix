import Link from "next/link";
import { Header } from "@/components/layout/header";
import { authConfigured } from "@/lib/auth/options";
import { SignInForm } from "./sign-in-form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Connexion",
  robots: { index: false, follow: false },
};
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Reprise après connexion : uniquement ces pages internes.
  const wanted = String((await searchParams).suite ?? "");
  const next =
    /^\/(commandes$|fournisseur$|comparaison(\?|$)|commander\?)/.test(wanted)
      ? wanted
      : "/compte";
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-md px-5 py-20">
        <h1 className="text-3xl font-bold">Bienvenue sur Atoutprix</h1>
        <p className="mb-8 mt-3 text-sm leading-6 text-muted-foreground">
          Recevez un lien de connexion personnel par e-mail. Aucun mot de passe
          à retenir.
        </p>
        {authConfigured() ? (
          <SignInForm next={next} />
        ) : (
          <div
            role="status"
            className="rounded-xl border border-border bg-muted p-5 text-sm leading-6"
          >
            La connexion sera disponible après configuration du service
            d’authentification. Vous pouvez consulter le comparateur public sans
            compte.
          </div>
        )}
        <Link className="mt-5 block text-primary underline" href="/demande">
          Pas encore invité ? Demander un compte
        </Link>
      </main>
    </>
  );
}
