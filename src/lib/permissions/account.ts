import "server-only";
import { currentUserId } from "./index";
import { getDb } from "@/lib/db";
export async function accountAccess() {
  const userId = await currentUserId();
  if (!userId)
    return {
      authenticated: false,
      canManageOffers: false,
      canManageOrganizations: false,
      canReviewImports: false,
      canPublishCatalog: false,
      canManageRequests: false,
    };
  const roles = await getDb().platformUserRole.findMany({
    where: { userId, role: { platform: true } },
    select: {
      countryGrants: { select: { countryCode: true } },
      role: {
        select: {
          permissions: { select: { permission: { select: { key: true } } } },
        },
      },
    },
  });
  const keys = new Set(
    roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)),
  );
  return {
    authenticated: true,
    canManageOffers: keys.has("offers:manage"),
    canManageOrganizations:
      keys.has("organizations:manage") ||
      roles.some(
        (r) =>
          r.role.permissions.some(
            (p) => p.permission.key === "organizations:manage-country",
          ) && r.countryGrants.some((g) => g.countryCode === "ML"),
      ),
    canManageRequests: keys.has("access-requests:review"),
    canReviewImports: keys.has("imports:review"),
    canPublishCatalog: keys.has("catalog:publish"),
  };
}
export function hasAdminAccess(a: Awaited<ReturnType<typeof accountAccess>>) {
  return (
    a.canReviewImports ||
    a.canManageRequests ||
    a.canManageOffers ||
    a.canManageOrganizations
  );
}
