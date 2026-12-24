import { statusLabel } from "./schema";
const colors: Record<string, string> = {
  RESERVED: "bg-amber-100 text-amber-950",
  CONFIRMED: "bg-teal-100 text-teal-950",
  READY: "bg-teal-700 text-white",
  DELIVERED: "bg-teal-900 text-white",
};
export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${colors[status] ?? "bg-stone-200 text-stone-800"}`}
    >
      {statusLabel(status)}
    </span>
  );
}
export const orderDate = (date: Date) =>
  date.toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Bamako",
  });
