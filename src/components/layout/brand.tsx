import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Logo historique récupéré à l'identique ; les marges transparentes sont contenues à l'affichage. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Atoutprix, accueil"
      className={cn(
        "flex h-14 w-40 shrink-0 items-center overflow-hidden",
        !compact && "sm:w-[220px]",
      )}
    >
      <Image
        src="/brand/atoutprix-original.png"
        alt="Atoutprix.net — le meilleur prix"
        width={1024}
        height={400}
        sizes={compact ? "160px" : "(min-width: 640px) 220px, 160px"}
        className="h-auto w-full"
        loading={compact ? "lazy" : "eager"}
      />
    </Link>
  );
}
