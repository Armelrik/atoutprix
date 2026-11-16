// URL publique canonique (NEXTAUTH_URL en production, sinon développement).
export const siteUrl = () =>
  new URL(process.env.NEXTAUTH_URL || "http://localhost:3000");
export const absoluteUrl = (path: string) =>
  new URL(path, siteUrl()).toString();
