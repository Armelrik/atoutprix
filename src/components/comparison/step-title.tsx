import type { ReactNode } from "react";
import { Check } from "lucide-react";

export function StepTitle({
  id,
  step,
  done = false,
  children,
}: {
  id: string;
  step?: number;
  done?: boolean;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      className="mb-4 flex items-center gap-3 text-lg font-bold outline-none"
    >
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm text-white"
      >
        {done ? <Check size={16} /> : step}
      </span>
      {children}
      {done && <span className="sr-only"> choisi</span>}
    </h2>
  );
}
