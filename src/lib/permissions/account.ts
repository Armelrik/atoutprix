import "server-only";
import { currentUserId } from "./index";
import { getDb } from "@/lib/db";
export async function accountAccess() {
  const userId = await currentUserId();
  if (!userId)
    return {
      authenticated: false,
      canReviewImports: false,
      canPublishCatalog: false,
      canManageRequests: false,
    };
  const roles = await getDb().platformUserRole.findMany({
    where: { userId, role: { platform: true } },
    select: {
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
    canManageRequests: keys.has("access-requests:review"),
    canReviewImports: keys.has("imports:review"),
    canPublishCatalog: keys.has("catalog:publish"),
  };
}
