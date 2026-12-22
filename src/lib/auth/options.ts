import "server-only";
import type { NextAuthOptions } from "next-auth";
import EmailProvider from "next-auth/providers/email";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { getDb } from "@/lib/db";
import { sendVerificationRequest } from "./email";
import { z } from "zod";
export function authConfigured() {
  return Boolean(
    process.env.DATABASE_URL &&
    process.env.NEXTAUTH_SECRET &&
    process.env.EMAIL_SERVER &&
    process.env.EMAIL_FROM,
  );
}
export function getAuthOptions(): NextAuthOptions {
  if (!authConfigured()) throw new Error("Authentification non configurée");
  return {
    adapter: PrismaAdapter(getDb()),
    secret: process.env.NEXTAUTH_SECRET,
    session: { strategy: "database" },
    providers: [
      EmailProvider({
        server: process.env.EMAIL_SERVER,
        from: process.env.EMAIL_FROM,
        maxAge: 15 * 60,
        sendVerificationRequest,
        normalizeIdentifier: (value) =>
          z.email().max(254).parse(value.trim().toLowerCase()),
      }),
    ],
    pages: {
      signIn: "/connexion",
      verifyRequest: "/connexion/verification",
      error: "/connexion",
    },
    callbacks: {
      async signIn({ user }) {
        if (!user.email) return false;
        const email = user.email.trim().toLowerCase();
        const db = getDb();
        if (
          await db.user.findUnique({ where: { email }, select: { id: true } })
        )
          return true;
        return Boolean(
          await db.accessRequest.findFirst({
            where: { email, status: "approved" },
            select: { id: true },
          }),
        );
      },
      async session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
    },
  };
}
