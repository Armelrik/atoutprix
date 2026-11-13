import { describe, it, expect, vi } from "vitest";
import { createTransport } from "nodemailer";
import type { SendVerificationRequestParams } from "next-auth/providers/email";
vi.mock("nodemailer", async (importOriginal) => {
  const real = await importOriginal<typeof import("nodemailer")>();
  return { ...real, createTransport: vi.fn(real.createTransport) };
});
import { sendVerificationRequest } from "@/lib/auth/email";
describe("transport e-mail Auth.js", () => {
  it("la version corrigée de Nodemailer produit un message via son API standard", async () => {
    const result = await createTransport({
      streamTransport: true,
      buffer: true,
    }).sendMail({
      from: "test@example.test",
      to: "fixture@example.test",
      subject: "Fixture",
      text: "Test isolé",
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    expect(String(result.message)).toContain("Test isol=C3=A9");
  });
  it("refuse les adresses composites avant tout envoi", async () => {
    vi.mocked(createTransport).mockClear();
    await expect(
      sendVerificationRequest({
        identifier: "a@example.test,b@example.test",
        url: "http://localhost/test",
        provider: { server: "smtp://localhost" },
      } as SendVerificationRequestParams),
    ).rejects.toThrow();
    expect(createTransport).not.toHaveBeenCalled();
  });
});
