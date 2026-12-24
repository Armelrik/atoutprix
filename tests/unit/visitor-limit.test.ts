import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  rateLimit:
    vi.fn<(key: string, limit: number, seconds?: number) => Promise<boolean>>(),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
import {
  limitSignInEmail,
  limitVisitor,
  visitorNetwork,
} from "@/lib/visitor-limit";
const from = (ip: string) => new Headers({ "x-vercel-forwarded-for": ip });

describe("réseau du visiteur", () => {
  it("lit l'IPv4, y compris sous forme IPv6", () => {
    expect(visitorNetwork(from("203.0.113.7"))).toBe("203.0.113.7");
    expect(visitorNetwork(from("::ffff:203.0.113.7"))).toBe("203.0.113.7");
  });
  it("regroupe un abonné IPv6 par /64", () => {
    const network = visitorNetwork(from("2001:db8:0:1:aaaa::1"));
    expect(network).toBe("2001:db8:0:1::/64");
    expect(visitorNetwork(from("2001:0DB8::1:bbbb:0:0:2"))).toBe(network);
    expect(visitorNetwork(from("2001:db8:0:2::1"))).not.toBe(network);
  });
  it("ignore un X-Forwarded-For et une valeur invalide", () => {
    expect(
      visitorNetwork(new Headers({ "x-forwarded-for": "203.0.113.7" })),
    ).toBe("inconnu");
    expect(visitorNetwork(from("n'importe quoi"))).toBe("inconnu");
  });
});

describe("compteurs", () => {
  beforeEach(() => {
    const counts = new Map<string, number>();
    mocks.rateLimit.mockReset().mockImplementation(async (key, limit) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts.get(key)! <= limit;
    });
  });
  it("un visiteur bloqué ne bloque pas les autres", async () => {
    const a = from("203.0.113.7");
    expect(await limitVisitor("access", a, 1)).toBe(true);
    expect(await limitVisitor("access", a, 1)).toBe(false);
    expect(await limitVisitor("access", from("203.0.113.8"), 1)).toBe(true);
  });
  it("n'enregistre ni adresse IP ni e-mail en clair", async () => {
    await limitVisitor("access", from("203.0.113.7"), 1);
    await limitSignInEmail("a@example.test");
    const keys = mocks.rateLimit.mock.calls.map(([key]) => key);
    expect(keys[0]).toMatch(/^access:[a-f0-9]{32}$/);
    expect(keys[1]).toMatch(/^auth:email:[a-f0-9]{32}$/);
  });
  it("accorde cinq liens par adresse", async () => {
    for (let i = 0; i < 5; i++)
      expect(await limitSignInEmail("a@example.test")).toBe(true);
    expect(await limitSignInEmail("a@example.test")).toBe(false);
    expect(await limitSignInEmail("b@example.test")).toBe(true);
  });
});
