"use client";
import { useEffect, useRef, useState } from "react";
import {
  productTypeLabels,
  productTypes,
} from "@/features/purchase-requests/definitions";
import {
  draftSchema,
  MAX_REQUEST_ITEMS,
  type PurchaseDraft,
  type RequestItemInput,
} from "@/features/purchase-requests/schema";
import type { CsvNeedsPreview } from "@/features/purchase-requests/csv";
import { RequirementsEditor } from "./requirements";
import { RequestResults } from "./results";
import {
  buttonStyle,
  inputStyle,
  needsApi,
  type ReferenceData,
  type RequestDetail,
  type RequestList,
} from "./types";
const emptyDraft = (): PurchaseDraft => ({
  title: "Nouvelle liste d’achat",
  items: [],
});
function newItem(label = ""): RequestItemInput {
  return {
    clientId: crypto.randomUUID(),
    label,
    productType: "OTHER",
    categoryId: null,
    variantId: null,
    quantity: 1,
    unit: "Unité",
    packSize: 1,
    budget: null,
    neededBy: null,
    notes: "",
    requirements: [],
  };
}
export function PurchaseRequestsPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const base = `/api/organizations/${organizationId}/requests`;
  const [list, setList] = useState<RequestList | null>(null);
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [draft, setDraft] = useState<PurchaseDraft>(emptyDraft);
  const [baseline, setBaseline] = useState(JSON.stringify(emptyDraft()));
  const [step, setStep] = useState<"items" | "requirements">("items");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState<ReferenceData | null>(null);
  const [preview, setPreview] = useState<CsvNeedsPreview | null>(null);
  const createKey = useRef("");
  const dirty = JSON.stringify(draft) !== baseline;
  const historical =
    detail !== null && detail.viewedRevision !== detail.revision;
  const writable =
    !historical && (detail ? detail.canWrite : list?.canCreate === true);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      needsApi<RequestList>(base, undefined, controller.signal),
      needsApi<ReferenceData>(
        `${base}/reference`,
        undefined,
        controller.signal,
      ),
    ])
      .then(([lists, refs]) => {
        setList(lists);
        setReference(refs);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [base]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function operation(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opération impossible");
    } finally {
      setBusy(false);
    }
  }
  function adopt(result: RequestDetail) {
    setDetail(result);
    setDraft(result.draft);
    setBaseline(JSON.stringify(result.draft));
    setPreview(null);
  }
  async function open(id: string, revision?: number) {
    if (
      dirty &&
      !window.confirm(
        "Quitter ce brouillon sans enregistrer les modifications ?",
      )
    )
      return;
    await operation(async () => {
      adopt(
        await needsApi<RequestDetail>(
          `${base}/${id}${revision === undefined ? "" : `?revision=${revision}`}`,
        ),
      );
    });
  }
  function startNew() {
    if (
      dirty &&
      !window.confirm(
        "Quitter ce brouillon sans enregistrer les modifications ?",
      )
    )
      return;
    const next = emptyDraft();
    setDraft(next);
    setBaseline(JSON.stringify(next));
    setDetail(null);
    setPreview(null);
    setNotice("");
    setError("");
    setStep("items");
    createKey.current = "";
  }
  async function save() {
    await operation(async () => {
      const parsed = draftSchema.safeParse(draft);
      if (!parsed.success)
        throw new Error(
          parsed.error.issues
            .map((i) => `${i.path.join(".")} : ${i.message}`)
            .slice(0, 3)
            .join(" ; "),
        );
      if (!createKey.current) createKey.current = crypto.randomUUID();
      const saved = await needsApi<{ id: string }>(
        detail ? `${base}/${detail.id}` : base,
        detail
          ? { kind: "save", revision: detail.revision, draft: parsed.data }
          : { idempotencyKey: createKey.current, draft: parsed.data },
      );
      adopt(await needsApi<RequestDetail>(`${base}/${saved.id}`));
      setList(await needsApi<RequestList>(base));
      setNotice(
        "Brouillon enregistré. Vous pouvez le reprendre depuis cette entreprise.",
      );
    });
  }
  function replaceItem(item: RequestItemInput) {
    setDraft((value) => ({
      ...value,
      items: value.items.map((row) =>
        row.clientId === item.clientId ? item : row,
      ),
    }));
  }
  function append(items: RequestItemInput[]) {
    if (draft.items.length + items.length > MAX_REQUEST_ITEMS) {
      setError("Une liste contient au maximum 100 lignes.");
      return;
    }
    setDraft((value) => ({ ...value, items: [...value.items, ...items] }));
    setPreview(null);
  }
  async function previewFile(file?: File) {
    if (!file) return;
    await operation(async () => {
      if (file.size > 256 * 1024 || !file.name.toLowerCase().endsWith(".csv"))
        throw new Error("Choisissez un CSV UTF-8 de 256 Kio maximum.");
      const response = await fetch(`${base}/csv-preview`, {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: file,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setPreview(result);
    });
  }
  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
          {detail && (
            <button
              disabled={busy}
              onClick={() => void open(detail.id)}
              className="ml-3 underline"
            >
              Recharger la version courante
            </button>
          )}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900"
        >
          {notice}
        </p>
      )}
      {!list || !reference ? (
        <p role="status">Chargement des listes et du catalogue…</p>
      ) : (
        <>
          <section className="rounded-2xl border border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Brouillons enregistrés</h2>
              {list.canCreate && (
                <button
                  disabled={busy}
                  className={buttonStyle}
                  onClick={startNew}
                >
                  Nouvelle liste
                </button>
              )}
            </div>
            {!list.requests.length ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Aucune liste visible pour votre compte.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {list.requests.map((request) => (
                  <li key={request.id}>
                    <button
                      disabled={busy}
                      className="flex w-full flex-wrap justify-between gap-2 py-3 text-left text-sm hover:text-primary"
                      onClick={() => void open(request.id)}
                    >
                      <span className="font-medium">{request.title}</span>
                      <span>
                        Version {request.revision + 1} ·{" "}
                        {new Date(request.updatedAt).toLocaleDateString(
                          "fr-FR",
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex items-center gap-4 text-sm">
              <button
                disabled={busy || list.page === 1}
                className="text-primary underline disabled:opacity-40"
                onClick={() =>
                  void operation(async () =>
                    setList(
                      await needsApi<RequestList>(
                        `${base}?page=${list.page - 1}`,
                      ),
                    ),
                  )
                }
              >
                Précédent
              </button>
              <span>Page {list.page}</span>
              <button
                disabled={busy || !list.hasNext}
                className="text-primary underline disabled:opacity-40"
                onClick={() =>
                  void operation(async () =>
                    setList(
                      await needsApi<RequestList>(
                        `${base}?page=${list.page + 1}`,
                      ),
                    ),
                  )
                }
              >
                Suivant
              </button>
            </div>
          </section>
          {(list.canCreate || detail) && (
            <>
              <section className="space-y-5 rounded-2xl border border-border p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold">
                    {detail
                      ? `Version ${detail.viewedRevision + 1}${historical ? " — historique en lecture seule" : ""}`
                      : "Nouveau brouillon"}
                    {dirty ? " · Modifications non enregistrées" : ""}
                  </p>
                  {detail && (
                    <label className="text-sm">
                      Historique
                      <select
                        disabled={busy}
                        className={inputStyle}
                        value={detail.viewedRevision}
                        onChange={(e) =>
                          void open(detail.id, Number(e.target.value))
                        }
                      >
                        {detail.history.map((version) => (
                          <option
                            key={version.revision}
                            value={version.revision}
                          >
                            Version {version.revision + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <label className="block text-sm font-medium">
                  Nom de la liste
                  <input
                    className={inputStyle}
                    disabled={!writable || busy}
                    maxLength={160}
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                  />
                </label>
                <nav
                  aria-label="Étapes de la liste"
                  className="flex flex-wrap gap-3"
                >
                  <button
                    aria-current={step === "items" ? "step" : undefined}
                    className={
                      step === "items"
                        ? buttonStyle
                        : "rounded-lg border border-border px-4 py-2 text-sm"
                    }
                    onClick={() => setStep("items")}
                  >
                    1. Articles et quantités
                  </button>
                  <button
                    aria-current={step === "requirements" ? "step" : undefined}
                    className={
                      step === "requirements"
                        ? buttonStyle
                        : "rounded-lg border border-border px-4 py-2 text-sm"
                    }
                    onClick={() => setStep("requirements")}
                  >
                    2. Caractéristiques détaillées
                  </button>
                </nav>
                {step === "items" ? (
                  <div className="space-y-5">
                    {writable && (
                      <details className="rounded-xl bg-muted/40 p-4">
                        <summary className="cursor-pointer text-sm font-semibold">
                          Ajouter depuis le catalogue
                        </summary>
                        <div className="mt-3 grid gap-3 md:grid-cols-[2fr_1fr_auto]">
                          <label className="text-sm">
                            Produit recherché
                            <input
                              className={inputStyle}
                              value={query}
                              maxLength={120}
                              onChange={(e) => setQuery(e.target.value)}
                            />
                          </label>
                          <label className="text-sm">
                            Catégorie
                            <select
                              className={inputStyle}
                              value={category}
                              onChange={(e) => setCategory(e.target.value)}
                            >
                              <option value="">Toutes</option>
                              {reference.categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            disabled={
                              busy || (query.trim().length < 2 && !category)
                            }
                            className={`${buttonStyle} self-end`}
                            onClick={() =>
                              void operation(async () =>
                                setSearch(
                                  await needsApi<ReferenceData>(
                                    `${base}/reference?${new URLSearchParams({ q: query, ...(category ? { categoryId: category } : {}) })}`,
                                  ),
                                ),
                              )
                            }
                          >
                            Rechercher
                          </button>
                        </div>
                        {search && (
                          <div className="mt-4 space-y-2">
                            {!search.candidates.length && (
                              <p className="text-sm">
                                Aucune référence trouvée. Ajoutez un besoin
                                libre ci-dessous.
                              </p>
                            )}
                            {search.candidates.map((candidate) => (
                              <div
                                key={candidate.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                              >
                                <span className="text-sm">
                                  {candidate.product.name} · {candidate.label} ·{" "}
                                  {candidate.unit} × {candidate.packSize}
                                </span>
                                <button
                                  disabled={
                                    busy ||
                                    draft.items.length >= MAX_REQUEST_ITEMS
                                  }
                                  className="text-sm text-primary underline"
                                  onClick={() =>
                                    append([
                                      {
                                        ...newItem(candidate.product.name),
                                        variantId: candidate.id,
                                        categoryId:
                                          candidate.product.categoryId,
                                        unit: candidate.unit,
                                        packSize: candidate.packSize,
                                      },
                                    ])
                                  }
                                >
                                  Ajouter cette référence
                                </button>
                              </div>
                            ))}
                            {search.candidatesTruncated && (
                              <p className="text-xs">
                                20 candidats affichés : affinez la recherche.
                              </p>
                            )}
                          </div>
                        )}
                      </details>
                    )}
                    {draft.items.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        Ajoutez une référence, une catégorie ou un besoin libre.
                        Vous pourrez préciser ses caractéristiques à l’étape
                        suivante.
                      </p>
                    )}
                    {draft.items.map((item, index) => (
                      <fieldset
                        key={item.clientId}
                        disabled={!writable || busy}
                        className="rounded-xl border border-border p-4"
                      >
                        <legend className="px-2 text-sm font-semibold">
                          Article {index + 1}
                        </legend>
                        <div className="grid gap-3 md:grid-cols-2">
                          <label className="text-sm">
                            Désignation ou besoin libre
                            <input
                              className={inputStyle}
                              value={item.label}
                              maxLength={200}
                              onChange={(e) =>
                                replaceItem({ ...item, label: e.target.value })
                              }
                            />
                          </label>
                          <label className="text-sm">
                            Type de produit
                            <select
                              className={inputStyle}
                              value={item.productType}
                              onChange={(e) =>
                                replaceItem({
                                  ...item,
                                  productType: e.target
                                    .value as RequestItemInput["productType"],
                                  requirements: [],
                                })
                              }
                            >
                              {productTypes.map((type) => (
                                <option key={type} value={type}>
                                  {productTypeLabels[type]}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm">
                            Catégorie du catalogue (facultative)
                            <select
                              className={inputStyle}
                              value={item.categoryId ?? ""}
                              onChange={(e) =>
                                replaceItem({
                                  ...item,
                                  categoryId: e.target.value || null,
                                  variantId: null,
                                })
                              }
                            >
                              <option value="">
                                À préciser / besoin libre
                              </option>
                              {reference.categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            <label className="text-sm">
                              Quantité
                              <input
                                type="number"
                                min={1}
                                max={100000}
                                className={inputStyle}
                                value={
                                  Number.isFinite(item.quantity)
                                    ? item.quantity
                                    : ""
                                }
                                onChange={(e) =>
                                  replaceItem({
                                    ...item,
                                    quantity: e.target.valueAsNumber,
                                  })
                                }
                              />
                            </label>
                            <label className="text-sm">
                              Unité
                              <input
                                className={inputStyle}
                                value={item.unit}
                                maxLength={60}
                                onChange={(e) =>
                                  replaceItem({ ...item, unit: e.target.value })
                                }
                              />
                            </label>
                            <label className="text-sm">
                              Unités par lot
                              <input
                                type="number"
                                min={1}
                                max={100000}
                                className={inputStyle}
                                value={
                                  Number.isFinite(item.packSize)
                                    ? item.packSize
                                    : ""
                                }
                                onChange={(e) =>
                                  replaceItem({
                                    ...item,
                                    packSize: e.target.valueAsNumber,
                                  })
                                }
                              />
                            </label>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-4 text-xs">
                          {item.variantId && (
                            <button
                              className="text-primary underline"
                              onClick={() =>
                                replaceItem({ ...item, variantId: null })
                              }
                            >
                              Détacher la référence choisie
                            </button>
                          )}
                          <button
                            className="text-red-700 underline"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                items: draft.items.filter(
                                  (i) => i.clientId !== item.clientId,
                                ),
                              })
                            }
                          >
                            Retirer cette ligne
                          </button>
                        </div>
                      </fieldset>
                    ))}
                    {writable && (
                      <div className="flex flex-wrap items-center gap-4">
                        <button
                          disabled={
                            busy || draft.items.length >= MAX_REQUEST_ITEMS
                          }
                          className={buttonStyle}
                          onClick={() => append([newItem()])}
                        >
                          Ajouter un besoin libre
                        </button>
                        <label className="cursor-pointer text-sm text-primary underline">
                          Importer un CSV
                          <input
                            aria-label="Importer un CSV de besoins"
                            type="file"
                            accept=".csv,text/csv"
                            disabled={busy}
                            className="ml-3 max-w-56 text-xs"
                            onChange={(e) => {
                              void previewFile(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    )}
                    {writable && (
                      <details className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer">
                          Format du CSV
                        </summary>
                        <p className="mt-2">
                          UTF-8, 256 Kio, 100 lignes maximum. Colonnes :
                          designation;quantite;unite;conditionnement;type. Types
                          acceptés : Ordinateur, Clavier, Souris, Imprimante,
                          Fournitures de bureau, Autre besoin. Les lignes
                          restent à compléter à l’étape 2.
                        </p>
                      </details>
                    )}
                    {preview && (
                      <section className="rounded-xl border border-primary p-4">
                        <h3 className="font-semibold">Aperçu de l’import</h3>
                        <p className="my-2 text-sm">
                          {preview.validCount} ligne(s) valide(s),{" "}
                          {preview.invalidCount} à corriger.
                        </p>
                        <ul className="max-h-64 overflow-auto text-sm">
                          {preview.rows.map((row) => (
                            <li
                              key={row.row}
                              className="border-b border-border py-2"
                            >
                              Ligne {row.row} :{" "}
                              {row.item
                                ? `${row.item.quantity} × ${row.item.label}`
                                : row.errors.join(" ; ")}
                            </li>
                          ))}
                        </ul>
                        <button
                          disabled={
                            busy ||
                            !preview.validCount ||
                            draft.items.length + preview.validCount >
                              MAX_REQUEST_ITEMS
                          }
                          className={`${buttonStyle} mt-3`}
                          onClick={() =>
                            append(
                              preview.rows.flatMap((r) =>
                                r.item ? [r.item] : [],
                              ),
                            )
                          }
                        >
                          Ajouter les {preview.validCount} lignes valides
                          {preview.invalidCount
                            ? ` (${preview.invalidCount} ignorées)`
                            : ""}
                        </button>
                        <button
                          className="ml-4 text-sm underline"
                          onClick={() => setPreview(null)}
                        >
                          Annuler l’import
                        </button>
                      </section>
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {!draft.items.length && (
                      <p>Ajoutez d’abord des articles à l’étape 1.</p>
                    )}
                    {draft.items.map((item) => (
                      <div
                        key={item.clientId}
                        className="rounded-xl border border-border p-4"
                      >
                        <RequirementsEditor
                          item={item}
                          definitions={reference.definitions}
                          onChange={replaceItem}
                          disabled={!writable || busy}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
                  {writable && (
                    <button
                      disabled={busy}
                      className={buttonStyle}
                      onClick={() => void save()}
                    >
                      {busy
                        ? "Opération en cours…"
                        : "Enregistrer le brouillon"}
                    </button>
                  )}
                  {writable && detail && (
                    <button
                      disabled={busy || dirty || !draft.items.length}
                      className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-40"
                      onClick={() =>
                        void operation(async () => {
                          await needsApi(`${base}/${detail.id}`, {
                            kind: "match",
                            revision: detail.revision,
                          });
                          adopt(
                            await needsApi<RequestDetail>(
                              `${base}/${detail.id}`,
                            ),
                          );
                          setNotice(
                            "Recherche terminée. Examinez les limites de chaque proposition.",
                          );
                        })
                      }
                    >
                      Rechercher les produits compatibles
                    </button>
                  )}
                  {dirty && (
                    <p className="text-xs text-muted-foreground">
                      Enregistrez les modifications avant de rechercher.
                    </p>
                  )}
                  {!writable && (
                    <p className="text-sm text-muted-foreground">
                      Lecture seule pour cette liste ou cette version.
                    </p>
                  )}
                </div>
              </section>
              {detail && !dirty && (
                <RequestResults
                  detail={detail}
                  organizationId={organizationId}
                />
              )}
              {detail?.matchRun && dirty && (
                <p className="text-sm text-muted-foreground">
                  Les résultats précédents sont masqués car les besoins ont
                  changé.
                </p>
              )}
            </>
          )}
          {reference.categoriesTruncated && (
            <p className="text-xs text-muted-foreground">
              Les 500 premières catégories sont proposées ; la recherche par
              désignation reste disponible.
            </p>
          )}
        </>
      )}
    </div>
  );
}
