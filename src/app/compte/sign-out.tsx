"use client";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div>
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            await signOut({ callbackUrl: "/" });
          } catch {
            setError(true);
            setBusy(false);
          }
        }}
      >
        {busy ? "Déconnexion…" : "Se déconnecter"}
      </Button>
      {error && <p role="alert">La déconnexion a échoué. Réessayez.</p>}
    </div>
  );
}
