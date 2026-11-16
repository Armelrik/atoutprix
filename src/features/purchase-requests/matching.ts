import Decimal from "decimal.js";
import type { AttributeDefinition } from "./definitions";
import { requirementProblem, type RequestItemInput } from "./schema";
export type MatchStatus =
  | "EXACT"
  | "EQUIVALENT_PROPOSE"
  | "INCOMPATIBLE"
  | "INFORMATION_MANQUANTE"
  | "NOT_FOUND";
export type MatchCandidate = {
  id: string;
  name: string;
  categoryId: string;
  unit: string;
  packSize: number;
  evidence: {
    definitionId: string;
    value: string;
    source: string;
    verifiedAt: string;
  }[];
};
export type MatchResult = {
  variantId: string | null;
  name: string;
  status: MatchStatus;
  reasons: string[];
  evidence: MatchCandidate["evidence"];
  unit: string | null;
  packSize: number | null;
};
const normalized = (value: string) =>
  value.normalize("NFKC").trim().toLocaleLowerCase("fr").replace(/\s+/gu, " ");
export function matchCandidate(
  item: RequestItemInput,
  candidate: MatchCandidate,
  definitions: AttributeDefinition[],
  now = new Date(),
): MatchResult {
  const reasons: string[] = [];
  let incompatible = false,
    unknown = false,
    preferenceMissed = false;
  if (
    normalized(item.unit) !== normalized(candidate.unit) ||
    item.packSize !== candidate.packSize
  ) {
    incompatible = true;
    reasons.push(
      "Unité ou conditionnement différent ; aucune conversion automatique.",
    );
  }
  if (item.categoryId && candidate.categoryId !== item.categoryId) {
    incompatible = true;
    reasons.push("Catégorie différente de celle demandée.");
  }
  const evidenceUsed: MatchCandidate["evidence"] = [];
  for (const requirement of item.requirements) {
    const definition = definitions.find(
      (d) => d.id === requirement.definitionId,
    );
    const evidence = candidate.evidence.find(
      (e) => e.definitionId === requirement.definitionId,
    );
    const label = definition?.label ?? "Attribut";
    const date = evidence ? new Date(evidence.verifiedAt) : null;
    const problem = requirementProblem(
      requirement,
      definition,
      item.productType,
    );
    if (
      problem ||
      !evidence ||
      !evidence.source.trim() ||
      !date ||
      !Number.isFinite(date.getTime()) ||
      date > now ||
      requirementProblem(
        { ...requirement, value: evidence.value },
        definition,
        item.productType,
      )
    ) {
      unknown = true;
      reasons.push(
        `${label} : valeur vérifiée manquante ou inexploitable (${requirement.importance === "REQUIRED" ? "obligatoire" : "préférence"}).`,
      );
      continue;
    }
    evidenceUsed.push(evidence);
    const comparison =
      definition!.valueType === "NUMBER"
        ? new Decimal(evidence.value).cmp(requirement.value)
        : normalized(evidence.value) === normalized(requirement.value)
          ? 0
          : 1;
    const satisfied =
      requirement.operator === "MIN"
        ? comparison >= 0
        : requirement.operator === "MAX"
          ? comparison <= 0
          : comparison === 0;
    if (!satisfied) {
      if (requirement.importance === "REQUIRED") incompatible = true;
      else preferenceMissed = true;
      reasons.push(
        `${label} : ${evidence.value}${definition?.unit ? ` ${definition.unit}` : ""}, ${requirement.importance === "REQUIRED" ? "exigence non satisfaite" : "préférence non satisfaite"}.`,
      );
    } else
      reasons.push(
        `${label} : exigence renseignée satisfaite par une valeur vérifiée.`,
      );
  }
  if (item.budget !== null || item.neededBy !== null || item.notes.trim()) {
    unknown = true;
    reasons.push(
      "Budget, délai ou contraintes libres à vérifier dans les offres/devis ; non établis par le catalogue.",
    );
  }
  if (item.variantId !== candidate.id)
    reasons.push(
      "Candidat proposé : son équivalence avec le besoin reste à confirmer.",
    );
  const status: MatchStatus = incompatible
    ? "INCOMPATIBLE"
    : unknown
      ? "INFORMATION_MANQUANTE"
      : preferenceMissed || item.variantId !== candidate.id
        ? "EQUIVALENT_PROPOSE"
        : "EXACT";
  if (!item.requirements.length)
    reasons.push(
      "Aucune caractéristique technique renseignée : seule la référence et le conditionnement sont contrôlés.",
    );
  reasons.push(
    "Aucun prix, stock ou délai de livraison n’est garanti par ce rapprochement.",
  );
  return {
    variantId: candidate.id,
    name: candidate.name,
    status,
    reasons,
    evidence: evidenceUsed,
    unit: candidate.unit,
    packSize: candidate.packSize,
  };
}
export function noCandidate(): MatchResult {
  return {
    variantId: null,
    name: "Besoin non résolu",
    status: "NOT_FOUND",
    reasons: [
      "Aucun candidat trouvé dans le catalogue consulté. Le besoin est conservé pour une consultation ultérieure.",
    ],
    evidence: [],
    unit: null,
    packSize: null,
  };
}
