"use client";
import Link from "next/link";
import {
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  approverRoles,
  buyerRoleKeys,
  organizationPermissions,
  roleDefinitions,
  type OrganizationRole,
} from "@/features/organizations/roles";
type Organization = { id: string; legalName: string };
type Member = {
  id: string;
  revision: number;
  active: boolean;
  departmentId: string | null;
  approvalLimit: string | null;
  user: { name: string | null; email: string | null };
  roles: { role: { key: string } }[];
  overrides: { effect: string; permission: { key: string } }[];
};
type Policy = {
  id: string;
  name: string;
  active: boolean;
  minimum: string;
  maximum: string | null;
  departmentId: string | null;
  steps: { role: { key: string } }[];
};
type Approval = {
  id: string;
  title: string;
  description: string;
  amount: string;
  status: string;
  revision: number;
  currentStep: number;
  requesterId: string;
  policy: Policy;
  decisions: {
    id: string;
    decision: string;
    reason: string;
    step: number;
    createdAt: string;
  }[];
};
type Workspace = {
  organization: { id: string; name: string };
  memberId: string;
  permissions: string[];
  departments: { id: string; name: string }[];
  members: Member[];
  policies: Policy[];
  requests: Approval[];
  invitations: { id: string; email: string; expiresAt: string }[];
  logs: { id: string; action: string; createdAt: string }[];
  limit: number;
};
const inputClass =
  "mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm";
const actionClass =
  "rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const statusNames: Record<string, string> = {
  IN_REVIEW: "En cours de validation",
  APPROVED: "Approuvée",
  REJECTED: "Refusée",
  CHANGES_REQUESTED: "Modification demandée",
};
const roleLabel = (key: string) =>
  roleDefinitions[key as OrganizationRole]?.label ?? key;
async function request<T>(
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Service indisponible");
  return result;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
function Roles({ values = ["buyer:requester"] }: { values?: string[] }) {
  return (
    <Field label="Rôles cumulables (plusieurs choix possibles)">
      <select
        name="roles"
        multiple
        defaultValue={values}
        className={inputClass}
        size={6}
        required
      >
        {buyerRoleKeys.map((key) => (
          <option key={key} value={key}>
            {roleLabel(key)}
          </option>
        ))}
      </select>
    </Field>
  );
}
function Department({
  data,
  value = "",
  general = "Aucun département",
}: {
  data: Workspace;
  value?: string;
  general?: string;
}) {
  return (
    <Field label="Département">
      <select name="departmentId" defaultValue={value} className={inputClass}>
        <option value="">{general}</option>
        {data.departments.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function OrganizationPanel({
  requestsEnabled = false,
}: {
  requestsEnabled?: boolean;
}) {
  const submission = useRef({ fingerprint: "", key: "" });
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [invitations, setInvitations] = useState<
    { id: string; organization: { legalName: string } }[]
  >([]);
  const [selected, setSelected] = useState("");
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState("approvals");
  useEffect(() => {
    const controller = new AbortController();
    request<{ organizations: Organization[]; invitations: typeof invitations }>(
      "/api/organizations",
      undefined,
      controller.signal,
    )
      .then((result) => {
        setOrganizations(result.organizations);
        setInvitations(result.invitations);
        setSelected((value) => value || result.organizations[0]?.id || "");
        setLoading(false);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    request<Workspace>(
      `/api/organizations/${selected}`,
      undefined,
      controller.signal,
    )
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(e.message);
        }
      });
    return () => controller.abort();
  }, [selected, refresh]);
  async function mutate(body: unknown, url = `/api/organizations/${selected}`) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(url, body);
      if (
        typeof body === "object" &&
        body !== null &&
        "kind" in body &&
        body.kind === "submit"
      )
        submission.current = { fingerprint: "", key: "" };
      setData(null);
      setNotice("Modification enregistrée.");
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Échec de l’opération");
    } finally {
      setBusy(false);
    }
  }
  function submissionKey(f: FormData) {
    const fingerprint = JSON.stringify([
      f.get("title"),
      f.get("description"),
      f.get("amount"),
      selected,
    ]);
    if (submission.current.fingerprint !== fingerprint)
      submission.current = { fingerprint, key: crypto.randomUUID() };
    return submission.current.key;
  }
  function form(
    event: FormEvent<HTMLFormElement>,
    build: (f: FormData) => unknown,
  ) {
    event.preventDefault();
    void mutate(build(new FormData(event.currentTarget)));
  }
  const can = (permission: string) => data?.permissions.includes(permission);
  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-primary">
          {notice}
        </p>
      )}
      {loading && <p role="status">Chargement de vos entreprises…</p>}
      {invitations.length > 0 && (
        <Section title="Invitations reçues">
          <ul className="space-y-3">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <span>{invitation.organization.legalName}</span>
                <button
                  disabled={busy}
                  className={actionClass}
                  onClick={() =>
                    void mutate(
                      { id: invitation.id },
                      "/api/organizations/invitations",
                    )
                  }
                >
                  Accepter l’invitation
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!loading && organizations.length === 0 && (
        <p>
          Aucune entreprise associée à ce compte. Votre administrateur peut vous
          inviter avec votre adresse e-mail vérifiée.
        </p>
      )}
      {organizations.length > 0 && (
        <Field label="Entreprise active">
          <select
            value={selected}
            disabled={busy}
            onChange={(e) => {
              setData(null);
              setError("");
              setNotice("");
              setSelected(e.target.value);
            }}
            className={inputClass}
          >
            {organizations.map((o) => (
              <option value={o.id} key={o.id}>
                {o.legalName}
              </option>
            ))}
          </select>
        </Field>
      )}
      {selected && !data && !error && (
        <p role="status">Chargement de l’espace…</p>
      )}
      {data && (
        <>
          {requestsEnabled && can("requests:read") && (
            <Link
              href={`/entreprise/${selected}/besoins`}
              className="inline-block rounded-xl border border-primary px-5 py-3 font-semibold text-primary"
            >
              Mes listes de besoins →
            </Link>
          )}
          <nav
            aria-label="Sections de l’entreprise"
            className="flex flex-wrap gap-2"
          >
            {[
              ["approvals", "Approbations"],
              ...(can("members:read") ? [["team", "Équipe"]] : []),
              ...(can("policies:manage") ? [["policies", "Politiques"]] : []),
              ...(can("audit:read") ? [["audit", "Historique"]] : []),
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                aria-pressed={tab === key}
                className={
                  tab === key
                    ? actionClass
                    : "rounded-lg border border-border px-4 py-2 text-sm"
                }
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === "approvals" && (
            <div className="space-y-5">
              <p className="text-sm text-muted-foreground">
                Les demandes valident un montant et un motif. Elles ne passent
                aucune commande et ne déclenchent aucun paiement. Le montant
                doit inclure taxes et livraison.
              </p>
              {can("approvals:submit") && (
                <Section title="Soumettre une demande">
                  <form
                    className="grid gap-4"
                    onSubmit={(e) =>
                      form(e, (f) => ({
                        kind: "submit",
                        title: f.get("title"),
                        description: f.get("description"),
                        amount: f.get("amount"),
                        idempotencyKey: submissionKey(f),
                      }))
                    }
                  >
                    <Field label="Objet">
                      <input
                        required
                        name="title"
                        minLength={3}
                        maxLength={160}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Besoin et justification">
                      <textarea
                        required
                        name="description"
                        minLength={10}
                        maxLength={2000}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Montant total TTC, livraison incluse (XOF)">
                      <input
                        required
                        name="amount"
                        inputMode="numeric"
                        pattern="[0-9]+"
                        maxLength={15}
                        className={inputClass}
                      />
                    </Field>
                    <button disabled={busy} className={actionClass}>
                      Soumettre à validation
                    </button>
                  </form>
                </Section>
              )}
              <Section title="Demandes et décisions">
                {data.requests.length === 0 ? (
                  <p>Aucune demande visible pour votre compte.</p>
                ) : (
                  <div className="space-y-5">
                    {data.requests.map((r) => (
                      <article
                        key={r.id}
                        className="rounded-xl border border-border p-4"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <h3 className="font-semibold">{r.title}</h3>
                          <span>
                            {new Intl.NumberFormat("fr-FR").format(
                              Number(r.amount),
                            )}{" "}
                            XOF
                          </span>
                        </div>
                        <p className="my-2 text-sm">{r.description}</p>
                        <p className="text-sm font-medium text-primary">
                          {statusNames[r.status]} · Étape {r.currentStep}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Politique : {r.policy.name} ·{" "}
                          {r.policy.steps
                            .map((s) => roleLabel(s.role.key))
                            .join(" → ")}
                        </p>
                        {r.decisions.map((d) => (
                          <p
                            key={d.id}
                            className="mt-2 border-l-2 border-primary pl-3 text-sm"
                          >
                            Étape {d.step} — {statusNames[d.decision]} :{" "}
                            {d.reason}
                          </p>
                        ))}
                        {can("approvals:decide") &&
                          r.status === "IN_REVIEW" &&
                          r.requesterId !== data.memberId && (
                            <form
                              className="mt-4 grid gap-3"
                              onSubmit={(e) =>
                                form(e, (f) => ({
                                  kind: "decide",
                                  id: r.id,
                                  revision: r.revision,
                                  decision: f.get("decision"),
                                  reason: f.get("reason"),
                                }))
                              }
                            >
                              <Field label="Décision">
                                <select name="decision" className={inputClass}>
                                  <option value="APPROVED">
                                    Approuver cette étape
                                  </option>
                                  <option value="REJECTED">Refuser</option>
                                  <option value="CHANGES_REQUESTED">
                                    Demander une modification
                                  </option>
                                </select>
                              </Field>
                              <Field label="Motif obligatoire">
                                <textarea
                                  name="reason"
                                  required
                                  minLength={5}
                                  maxLength={1000}
                                  className={inputClass}
                                />
                              </Field>
                              <button disabled={busy} className={actionClass}>
                                Enregistrer la décision
                              </button>
                            </form>
                          )}
                      </article>
                    ))}
                  </div>
                )}
              </Section>
            </div>
          )}
          {tab === "team" && can("members:read") && (
            <div className="space-y-5">
              {can("members:manage") && (
                <Section title="Inviter un membre">
                  <form
                    className="grid gap-4"
                    onSubmit={(e) =>
                      form(e, (f) => ({
                        kind: "invite",
                        email: f.get("email"),
                        roles: f.getAll("roles"),
                      }))
                    }
                  >
                    <Field label="Adresse e-mail">
                      <input
                        type="email"
                        name="email"
                        required
                        className={inputClass}
                      />
                    </Field>
                    <Roles />
                    <p className="text-xs text-muted-foreground">
                      L’invitation sera visible dans l’espace du destinataire
                      pendant 7 jours. Aucun e-mail n’est envoyé : prévenez-le
                      de se connecter avec cette adresse.
                    </p>
                    <button disabled={busy} className={actionClass}>
                      Créer l’invitation
                    </button>
                  </form>
                  {data.invitations.map((i) => (
                    <div
                      key={i.id}
                      className="mt-4 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-sm">{i.email} — en attente</span>
                      <button
                        className="text-sm text-primary underline"
                        disabled={busy}
                        onClick={() =>
                          void mutate({ kind: "revokeInvitation", id: i.id })
                        }
                      >
                        Révoquer
                      </button>
                    </div>
                  ))}
                </Section>
              )}
              {can("departments:manage") && (
                <Section title="Départements">
                  <p className="mb-3 text-sm">
                    {data.departments.map((d) => d.name).join(", ") ||
                      "Aucun département"}
                  </p>
                  <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(e) =>
                      form(e, (f) => ({
                        kind: "department",
                        name: f.get("name"),
                      }))
                    }
                  >
                    <Field label="Nom du département">
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={120}
                        className={inputClass}
                      />
                    </Field>
                    <button className={actionClass} disabled={busy}>
                      Ajouter
                    </button>
                  </form>
                </Section>
              )}
              <Section title="Membres">
                <div className="space-y-4">
                  {data.members.map((m) => (
                    <details
                      key={`${m.id}-${m.revision}`}
                      className="rounded-xl border border-border p-4"
                    >
                      <summary className="cursor-pointer font-medium">
                        {m.user.name || m.user.email} ·{" "}
                        {m.active ? "Actif" : "Désactivé"}
                      </summary>
                      <p className="my-2 text-sm">
                        {m.roles.map((r) => roleLabel(r.role.key)).join(", ")} ·
                        Plafond : {m.approvalLimit ?? "Non autorisé"}
                        {m.approvalLimit !== null ? " XOF" : ""}
                      </p>
                      {can("members:manage") &&
                        can("policies:manage") &&
                        m.id !== data.memberId && (
                          <form
                            className="grid gap-4"
                            onSubmit={(e) =>
                              form(e, (f) => ({
                                kind: "member",
                                id: m.id,
                                revision: m.revision,
                                active: f.get("active") === "on",
                                roles: f.getAll("roles"),
                                departmentId: f.get("departmentId") || null,
                                approvalLimit: f.get("approvalLimit") || null,
                                overrides: organizationPermissions
                                  .filter(
                                    (key) =>
                                      !key.startsWith("supplier:") &&
                                      key !== "comparison:professional",
                                  )
                                  .flatMap((key) =>
                                    f.get(`permission-${key}`)
                                      ? [
                                          {
                                            key,
                                            effect: f.get(`permission-${key}`),
                                          },
                                        ]
                                      : [],
                                  ),
                              }))
                            }
                          >
                            <label className="text-sm">
                              <input
                                type="checkbox"
                                name="active"
                                defaultChecked={m.active}
                              />{" "}
                              Membre actif
                            </label>
                            <Roles values={m.roles.map((r) => r.role.key)} />
                            <Department
                              data={data}
                              value={m.departmentId || ""}
                            />
                            <Field label="Plafond d’approbation XOF (vide = aucun droit financier)">
                              <input
                                name="approvalLimit"
                                defaultValue={m.approvalLimit ?? ""}
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={15}
                                className={inputClass}
                              />
                            </Field>
                            <details>
                              <summary className="cursor-pointer text-sm">
                                Permissions individuelles
                              </summary>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                {organizationPermissions
                                  .filter(
                                    (key) =>
                                      !key.startsWith("supplier:") &&
                                      key !== "comparison:professional",
                                  )
                                  .map((key) => (
                                    <Field
                                      key={key}
                                      label={permissionLabels[key] ?? key}
                                    >
                                      <select
                                        name={`permission-${key}`}
                                        className={inputClass}
                                        defaultValue={
                                          m.overrides.find(
                                            (o) => o.permission.key === key,
                                          )?.effect ?? ""
                                        }
                                      >
                                        <option value="">
                                          Selon les rôles
                                        </option>
                                        <option value="ALLOW">Autoriser</option>
                                        <option value="DENY">Refuser</option>
                                      </select>
                                    </Field>
                                  ))}
                              </div>
                            </details>
                            <button disabled={busy} className={actionClass}>
                              Enregistrer les habilitations
                            </button>
                          </form>
                        )}
                    </details>
                  ))}
                </div>
              </Section>
            </div>
          )}
          {tab === "policies" && can("policies:manage") && (
            <div className="space-y-5">
              <Section title="Nouvelle politique">
                <p className="mb-4 text-sm text-muted-foreground">
                  Une politique fixe les seuils et les niveaux de validation.
                  Les politiques utilisées restent conservées ; archivez-les
                  pour en créer une nouvelle version. Chaque niveau exige un
                  approbateur distinct.
                </p>
                <form
                  className="grid gap-4"
                  onSubmit={(e) =>
                    form(e, (f) => ({
                      kind: "policy",
                      name: f.get("name"),
                      departmentId: f.get("departmentId") || null,
                      minimum: f.get("minimum"),
                      maximum: f.get("maximum") || null,
                      steps: [f.get("step1"), f.get("step2")].filter(Boolean),
                    }))
                  }
                >
                  <Field label="Nom">
                    <input
                      name="name"
                      required
                      minLength={2}
                      maxLength={120}
                      className={inputClass}
                    />
                  </Field>
                  <Department data={data} general="Politique générale" />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Minimum TTC inclus (XOF)">
                      <input
                        name="minimum"
                        required
                        inputMode="numeric"
                        pattern="[0-9]+"
                        maxLength={15}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Maximum TTC inclus (vide = sans maximum)">
                      <input
                        name="maximum"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={15}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  {[1, 2].map((step) => (
                    <Field
                      key={step}
                      label={`Niveau ${step}${step === 2 ? " (facultatif)" : ""}`}
                    >
                      <select name={`step${step}`} className={inputClass}>
                        {step === 2 && (
                          <option value="">Aucun second niveau</option>
                        )}
                        {approverRoles.map((key) => (
                          <option value={key} key={key}>
                            {roleLabel(key)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ))}
                  <button disabled={busy} className={actionClass}>
                    Créer la politique
                  </button>
                </form>
              </Section>
              <Section title="Politiques enregistrées">
                {data.policies.length === 0 ? (
                  <p>Aucune politique. Les soumissions restent bloquées.</p>
                ) : (
                  data.policies.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4"
                    >
                      <div>
                        <h3 className="font-medium">
                          {p.name} {p.active ? "" : "(archivée)"}
                        </h3>
                        <p className="text-sm">
                          {p.minimum} à {p.maximum ?? "sans maximum"} XOF ·{" "}
                          {p.steps
                            .map((s) => roleLabel(s.role.key))
                            .join(" → ")}
                        </p>
                      </div>
                      {p.active && (
                        <button
                          disabled={busy}
                          className="text-sm text-primary underline"
                          onClick={() =>
                            void mutate({ kind: "archivePolicy", id: p.id })
                          }
                        >
                          Archiver
                        </button>
                      )}
                    </div>
                  ))
                )}
              </Section>
            </div>
          )}
          {tab === "audit" && can("audit:read") && (
            <Section title="Historique des actions">
              <ul className="space-y-3">
                {data.logs.map((log) => (
                  <li key={log.id} className="text-sm">
                    {new Date(log.createdAt).toLocaleString("fr-FR")} —{" "}
                    {auditLabels[log.action] ?? "Action enregistrée"}
                  </li>
                ))}
              </ul>
              {!data.logs.length && <p>Aucune action enregistrée.</p>}
            </Section>
          )}
          <p className="text-xs text-muted-foreground">
            Chaque liste présente au maximum les {data.limit} premiers éléments.
          </p>
        </>
      )}
    </div>
  );
}
const permissionLabels: Record<string, string> = {
  "requests:read": "Consulter ses listes de besoins",
  "requests:read-all": "Consulter les besoins de l’entreprise",
  "requests:write": "Modifier ses listes de besoins",
  "requests:write-all": "Modifier les besoins de l’entreprise",
  "members:read": "Consulter les membres",
  "members:manage": "Gérer les membres",
  "departments:manage": "Gérer les départements",
  "policies:manage": "Gérer les politiques et plafonds",
  "approvals:read": "Consulter ses demandes",
  "approvals:read-all": "Consulter toutes les demandes",
  "approvals:submit": "Soumettre une demande",
  "approvals:decide": "Décider selon son rôle et plafond",
  "audit:read": "Consulter l’historique",
};
const auditLabels: Record<string, string> = {
  "procurement.organization.create": "Entreprise créée",
  "procurement.invite": "Invitation créée",
  "procurement.invitation.accept": "Invitation acceptée",
  "procurement.revokeInvitation": "Invitation révoquée",
  "procurement.department": "Département ajouté",
  "procurement.member": "Habilitations modifiées",
  "procurement.policy": "Politique créée",
  "procurement.archivePolicy": "Politique archivée",
  "procurement.submit": "Demande soumise",
  "procurement.decide": "Décision enregistrée",
};
