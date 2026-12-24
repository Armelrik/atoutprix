"use client";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
const schema = z.object({ email: z.email().max(254) });
export function SignInForm({ next }: { next: string }) {
  const [message, setMessage] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  async function submit({ email }: z.infer<typeof schema>) {
    setMessage("");
    try {
      const result = await signIn("email", {
        email,
        callbackUrl: next,
        redirect: false,
      });
      setMessage(
        result?.error === "RateLimited"
          ? "Trop de demandes de lien. Utilisez le dernier lien reçu ou réessayez dans quelques minutes."
          : result?.ok
            ? "Si la demande est acceptée, vous recevrez un lien de connexion. Vérifiez votre messagerie."
            : "Le lien n’a pas pu être envoyé. Réessayez plus tard.",
      );
    } catch {
      setMessage("Le service est temporairement indisponible.");
    }
  }
  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4">
      <div>
        <label htmlFor="email">Adresse e-mail</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          {...register("email")}
        />
        {errors.email && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            Adresse e-mail invalide.
          </p>
        )}
      </div>
      <Button disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Envoi en cours…" : "Recevoir mon lien de connexion"}
      </Button>
      {message && (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
