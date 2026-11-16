"use client";
export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground print:hidden"
    >
      Imprimer ou enregistrer en PDF
    </button>
  );
}
