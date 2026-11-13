"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
export function AccountLink() {
  const [authenticated, setAuthenticated] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/account/access", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted)
          setAuthenticated(Boolean(data?.authenticated));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={authenticated ? "/compte" : "/connexion"}>
        {authenticated ? (
          <>
            <UserRound size={14} />
            Mon compte
          </>
        ) : (
          <>
            Connexion
            <ArrowUpRight size={14} />
          </>
        )}
      </Link>
    </Button>
  );
}
