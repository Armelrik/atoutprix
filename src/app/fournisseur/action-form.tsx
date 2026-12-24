"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import type { PortalState } from "./actions";

/** Formulaire du portail : champs masqués, bouton et message de résultat. */
export function ActionForm({
  action,
  hidden,
  submit,
  className = "cta",
  clearOnDone = false,
  children,
}: {
  action: (state: PortalState, form: FormData) => Promise<PortalState>;
  hidden: Record<string, string>;
  submit: string;
  className?: string;
  /** Vide les champs après un succès (invitations). */
  clearOnDone?: boolean;
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {
    error: "",
    done: "",
  });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clearOnDone && state.done) ref.current?.reset();
  }, [clearOnDone, state]);
  return (
    <form
      ref={ref}
      action={formAction}
      // `action` seul réinitialise les champs : une erreur effacerait la saisie.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-4"
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      {(state.error || state.done) && (
        <p
          role={state.error ? "alert" : "status"}
          className={`rounded-xl p-3 text-sm ${state.error ? "bg-red-50 text-red-800" : "bg-teal-50"}`}
        >
          {state.error || state.done}
        </p>
      )}
      <button className={className} disabled={pending}>
        {pending ? "Enregistrement…" : submit}
      </button>
    </form>
  );
}
