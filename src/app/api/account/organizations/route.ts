import { z } from "zod";
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/permissions";
import { getDb } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
export async function GET(request: Request) {
  try {
    const demo =
      z
        .enum(["true", "false"])
        .optional()
        .parse(new URL(request.url).searchParams.get("demo") ?? undefined) ===
      "true";
    const userId = await currentUserId();
    if (!userId)
      return NextResponse.json(
        { organizations: [] },
        { headers: privateHeaders },
      );
    const memberships = await getDb().organizationMember.findMany({
      where: {
        userId,
        active: true,
        organization: {
          deletedAt: null,
          ...(demo
            ? { legalName: { startsWith: "DÉMO" } }
            : { NOT: { legalName: { startsWith: "DÉMO" } } }),
          buyer: { professionalVerifiedAt: { not: null } },
        },
        roles: {
          some: {
            role: {
              platform: false,
              permissions: {
                some: { permission: { key: "comparison:professional" } },
              },
            },
          },
        },
      },
      select: { organization: { select: { id: true, legalName: true } } },
      take: 100,
    });
    return NextResponse.json(
      {
        organizations: memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.legalName,
        })),
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
