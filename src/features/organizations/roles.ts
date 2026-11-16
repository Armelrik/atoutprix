export const organizationPermissions = [
  "requests:read",
  "requests:read-all",
  "requests:write",
  "requests:write-all",
  "members:read",
  "members:manage",
  "departments:manage",
  "policies:manage",
  "approvals:read",
  "approvals:read-all",
  "approvals:submit",
  "approvals:decide",
  "audit:read",
  "comparison:professional",
  "quotes:read",
  "quotes:write",
  "quotes:validate",
  "quotes:export",
  "supplier:members:manage",
  "supplier:catalog:manage",
  "supplier:quotes:manage",
  "supplier:logistics:manage",
] as const;
export type OrganizationPermission = (typeof organizationPermissions)[number];
export const roleDefinitions = {
  "buyer:admin": {
    label: "Administrateur entreprise",
    permissions: [
      "requests:read",
      "requests:read-all",
      "requests:write",
      "requests:write-all",
      "members:read",
      "members:manage",
      "departments:manage",
      "policies:manage",
      "approvals:read",
      "approvals:read-all",
      "approvals:submit",
      "audit:read",
      "comparison:professional",
      "quotes:read",
      "quotes:write",
      "quotes:validate",
      "quotes:export",
    ],
  },
  "buyer:manager": {
    label: "Responsable achats",
    permissions: [
      "requests:read",
      "requests:read-all",
      "requests:write",
      "requests:write-all",
      "members:read",
      "approvals:read",
      "approvals:read-all",
      "approvals:submit",
      "approvals:decide",
      "comparison:professional",
      "quotes:read",
      "quotes:write",
      "quotes:validate",
      "quotes:export",
    ],
  },
  "buyer:operational": {
    label: "Operational Buyer",
    permissions: [
      "requests:read",
      "requests:read-all",
      "requests:write",
      "requests:write-all",
      "approvals:read",
      "approvals:submit",
      "comparison:professional",
      "quotes:read",
      "quotes:write",
    ],
  },
  "buyer:finance": {
    label: "Responsable financier / DAF",
    permissions: [
      "requests:read",
      "requests:read-all",
      "members:read",
      "approvals:read",
      "approvals:read-all",
      "approvals:decide",
      "audit:read",
      "quotes:read",
      "quotes:validate",
      "quotes:export",
    ],
  },
  "buyer:requester": {
    label: "Demandeur interne",
    permissions: [
      "requests:read",
      "requests:write",
      "approvals:read",
      "approvals:submit",
    ],
  },
  "buyer:auditor": {
    label: "Auditeur en lecture seule",
    permissions: [
      "requests:read",
      "requests:read-all",
      "members:read",
      "approvals:read",
      "approvals:read-all",
      "audit:read",
      "quotes:read",
      "quotes:export",
    ],
  },
  "supplier:admin": {
    label: "Administrateur fournisseur",
    permissions: [
      "members:read",
      "supplier:members:manage",
      "supplier:catalog:manage",
      "supplier:quotes:manage",
      "supplier:logistics:manage",
    ],
  },
  "supplier:catalog": {
    label: "Gestionnaire catalogue",
    permissions: ["supplier:catalog:manage"],
  },
  "supplier:sales": {
    label: "Commercial fournisseur",
    permissions: ["supplier:quotes:manage"],
  },
  "supplier:logistics": {
    label: "Responsable logistique",
    permissions: ["supplier:logistics:manage"],
  },
} satisfies Record<
  string,
  { label: string; permissions: readonly OrganizationPermission[] }
>;
export type OrganizationRole = keyof typeof roleDefinitions;
export const roleKeys = Object.keys(roleDefinitions) as OrganizationRole[];
export const buyerRoleKeys = roleKeys.filter((key) => key.startsWith("buyer:"));
export const approverRoles = ["buyer:manager", "buyer:finance"] as const;

export function effectivePermissions(
  roles: { platform: boolean; permissions: string[] }[],
  overrides: { key: string; effect: string }[],
) {
  const allowed = new Set<string>(organizationPermissions);
  const result = new Set(
    roles
      .filter((r) => !r.platform)
      .flatMap((r) => r.permissions)
      .filter((p) => allowed.has(p)),
  );
  for (const item of overrides)
    if (item.effect === "ALLOW" && allowed.has(item.key)) result.add(item.key);
  for (const item of overrides)
    if (item.effect === "DENY") result.delete(item.key);
  return result;
}
