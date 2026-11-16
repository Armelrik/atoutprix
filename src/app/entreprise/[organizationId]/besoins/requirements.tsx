"use client";
import type { AttributeDefinition } from "@/features/purchase-requests/definitions";
import type { RequestItemInput } from "@/features/purchase-requests/schema";
import { inputStyle } from "./types";
export function RequirementsEditor({
  item,
  definitions,
  onChange,
  disabled,
}: {
  item: RequestItemInput;
  definitions: AttributeDefinition[];
  onChange: (item: RequestItemInput) => void;
  disabled: boolean;
}) {
  function requirement(
    definition: AttributeDefinition,
    patch: Partial<RequestItemInput["requirements"][number]>,
  ) {
    const previous = item.requirements.find(
      (r) => r.definitionId === definition.id,
    );
    const next = {
      definitionId: definition.id,
      operator:
        definition.valueType === "NUMBER"
          ? ("MIN" as const)
          : ("EQUAL" as const),
      importance: "REQUIRED" as const,
      value: "",
      ...previous,
      ...patch,
    };
    onChange({
      ...item,
      requirements: [
        ...item.requirements.filter((r) => r.definitionId !== definition.id),
        ...(next.value ? [next] : []),
      ],
    });
  }
  return (
    <fieldset disabled={disabled} className="space-y-4 disabled:opacity-70">
      <legend className="mb-3 font-semibold">
        {item.label || "Besoin sans titre"}
      </legend>
      <p className="text-xs text-muted-foreground">
        Laissez vide ce qui n’est pas exigé. Une préférence ne bloque pas une
        proposition, mais son absence sera signalée.
      </p>
      {definitions
        .filter((d) => d.productType === item.productType)
        .map((definition) => {
          const value = item.requirements.find(
            (r) => r.definitionId === definition.id,
          );
          return (
            <div
              key={definition.id}
              className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-[2fr_1fr_1fr]"
            >
              <label className="text-sm">
                {definition.label}
                {definition.unit ? ` (${definition.unit})` : ""}
                {definition.valueType === "CHOICE" ? (
                  <select
                    className={inputStyle}
                    value={value?.value ?? ""}
                    onChange={(e) =>
                      requirement(definition, { value: e.target.value })
                    }
                  >
                    <option value="">Non précisé</option>
                    {definition.options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={inputStyle}
                    inputMode={
                      definition.valueType === "NUMBER" ? "decimal" : "text"
                    }
                    maxLength={300}
                    value={value?.value ?? ""}
                    onChange={(e) =>
                      requirement(definition, {
                        value:
                          definition.valueType === "NUMBER"
                            ? e.target.value.replace(",", ".")
                            : e.target.value,
                      })
                    }
                  />
                )}
              </label>
              <label className="text-sm">
                Comparaison
                <select
                  className={inputStyle}
                  disabled={!value}
                  value={
                    value?.operator ??
                    (definition.valueType === "NUMBER" ? "MIN" : "EQUAL")
                  }
                  onChange={(e) =>
                    requirement(definition, {
                      operator: e.target.value as "MIN" | "MAX" | "EQUAL",
                    })
                  }
                >
                  <option value="EQUAL">Valeur exacte</option>
                  {definition.valueType === "NUMBER" && (
                    <>
                      <option value="MIN">Au minimum</option>
                      <option value="MAX">Au maximum</option>
                    </>
                  )}
                </select>
              </label>
              <label className="text-sm">
                Importance
                <select
                  className={inputStyle}
                  disabled={!value}
                  value={value?.importance ?? "REQUIRED"}
                  onChange={(e) =>
                    requirement(definition, {
                      importance: e.target.value as "REQUIRED" | "PREFERRED",
                    })
                  }
                >
                  <option value="REQUIRED">Obligatoire</option>
                  <option value="PREFERRED">Préférée</option>
                </select>
              </label>
            </div>
          );
        })}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          Budget maximal de la ligne (XOF)
          <input
            className={inputStyle}
            inputMode="numeric"
            maxLength={15}
            value={item.budget ?? ""}
            onChange={(e) =>
              onChange({ ...item, budget: e.target.value || null })
            }
          />
        </label>
        <label className="text-sm">
          Date souhaitée
          <input
            type="date"
            className={inputStyle}
            value={item.neededBy ?? ""}
            onChange={(e) =>
              onChange({ ...item, neededBy: e.target.value || null })
            }
          />
        </label>
      </div>
      <label className="block text-sm">
        Autres contraintes ou compatibilités à vérifier
        <textarea
          className={inputStyle}
          maxLength={2000}
          value={item.notes}
          onChange={(e) => onChange({ ...item, notes: e.target.value })}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        Budget, délai et contraintes libres seront vérifiés lors de la
        comparaison des devis.
      </p>
    </fieldset>
  );
}
