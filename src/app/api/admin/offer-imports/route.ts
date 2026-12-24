import { requirePlatformPermission } from "@/lib/permissions";
import { handleOfferImport } from "@/server/http/offer-import";
export const maxDuration = 120;
export async function POST(request: Request) {
  return handleOfferImport(request, async () => ({
    actorId: await requirePlatformPermission("offers:manage"),
  }));
}
