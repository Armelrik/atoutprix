import "server-only";
import { getDb } from "@/lib/db";
export async function rateLimit(key: string, limit: number, seconds = 60) {
  const now = new Date();
  const expires = new Date(now.getTime() + seconds * 1000);
  const result = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limit_windows (key, count, "expiresAt") VALUES (${key}, 1, ${expires})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limit_windows."expiresAt" <= ${now} THEN 1 ELSE rate_limit_windows.count + 1 END,
      "expiresAt" = CASE WHEN rate_limit_windows."expiresAt" <= ${now} THEN ${expires} ELSE rate_limit_windows."expiresAt" END
    RETURNING count`;
  return result[0].count <= limit;
}
