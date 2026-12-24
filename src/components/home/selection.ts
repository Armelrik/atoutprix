"use client";
import { useSyncExternalStore } from "react";
import { identities, roles, type Identity, type Role } from "./views";

// Profil choisi sur l'accueil, gardé d'une page à l'autre pour la navigation.
// Simple préférence d'affichage : elle ne donne aucun droit.
type Selection = `${Identity}-${Role}`;
const key = "atoutprix.view";
const event = "atoutprix-view-change";
const fallback: Selection = "Particulier-Client";
const valid = identities.flatMap((i) =>
  roles.map((r): Selection => `${i}-${r}`),
);
let memory: Selection = fallback;

function snapshot(): Selection {
  try {
    const stored = localStorage.getItem(key);
    return valid.find((v) => v === stored) ?? memory;
  } catch {
    return memory;
  }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(event, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(event, callback);
  };
}
export function useSelection() {
  const value = useSyncExternalStore(subscribe, snapshot, () => fallback);
  const [identity, role] = value.split("-") as [Identity, Role];
  return { identity, role };
}
export function select(identity: Identity, role: Role) {
  memory = `${identity}-${role}`;
  try {
    localStorage.setItem(key, memory);
  } catch {}
  window.dispatchEvent(new Event(event));
}
