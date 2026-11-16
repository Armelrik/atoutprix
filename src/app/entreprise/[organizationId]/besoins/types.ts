import type { AttributeDefinition } from "@/features/purchase-requests/definitions";
import type { PurchaseDraft } from "@/features/purchase-requests/schema";
import type { MatchResult } from "@/features/purchase-requests/matching";
export type ReferenceData = {
  definitions: AttributeDefinition[];
  categories: { id: string; name: string }[];
  categoriesTruncated: boolean;
  candidates: {
    id: string;
    label: string;
    unit: string;
    packSize: number;
    product: { name: string; categoryId: string };
  }[];
  candidatesTruncated: boolean;
};
export type RequestDetail = {
  id: string;
  revision: number;
  viewedRevision: number;
  versionId: string;
  history: { revision: number; createdAt: string }[];
  canWrite: boolean;
  draft: PurchaseDraft;
  matchRun: {
    createdAt: string;
    results: { clientId: string; matches: MatchResult[] }[];
  } | null;
};
export type RequestList = {
  requests: {
    id: string;
    title: string;
    revision: number;
    updatedAt: string;
  }[];
  page: number;
  hasNext: boolean;
  canCreate: boolean;
};
export const inputStyle =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";
export const buttonStyle =
  "rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
export async function needsApi<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data.error +
        (data.fields?.length
          ? ` : ${data.fields
              .slice(0, 3)
              .map(
                (f: { path: string; message: string }) =>
                  `${f.path} — ${f.message}`,
              )
              .join(" ; ")}`
          : ""),
    );
  return data as T;
}
