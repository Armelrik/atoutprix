/**
 * Accessoires qu'une offre peut inclure. Liste fermée : les offres restent
 * comparables entre elles, et aucun texte libre ne peut révéler un fournisseur.
 */
export const accessoryTable: [label: string, match: RegExp][] = [
  ["Sacoche", /sacoches?|housses?/],
  ["Souris", /souris/],
  ["Clavier", /claviers?/],
  ["Chargeur", /chargeurs?/],
  ["Câbles", /cables?/],
  ["Casque", /casques?/],
  ["Stylet", /stylets?/],
  ["Adaptateur", /adaptateurs?/],
  ["Station d’accueil", /stations? d['’]accueil/],
];
export const accessoryNames = accessoryTable.map(([label]) => label);

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Sans doublon, dans l'ordre de la liste. */
export const sortAccessories = (values: readonly string[]) =>
  accessoryNames.filter((name) => values.includes(name));

/** « Sacoche, souris » ou « aucun » ; null si un mot n'est pas reconnu. */
export function parseAccessories(raw: string): string[] | null {
  if (/^aucun(?:e|s|es)?$/.test(fold(raw))) return [];
  const found: string[] = [];
  for (const word of raw.split(/[,;+/\n]|\bet\b/i).map(fold)) {
    if (!word) continue;
    const known = accessoryTable.find(([, match]) =>
      new RegExp(`^(?:${match.source})$`).test(word),
    );
    if (!known) return null;
    found.push(known[0]);
  }
  return found.length ? sortAccessories(found) : null;
}
