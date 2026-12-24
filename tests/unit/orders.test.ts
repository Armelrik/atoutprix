import { afterEach, describe, expect, it, vi } from "vitest";
const expireOrders = vi.hoisted(() => vi.fn(async () => 2));
vi.mock("@/server/services/orders", () => ({ expireOrders }));
vi.mock("@/features/orders/config", () => ({ ordersEnabled: () => true }));
import { GET } from "@/app/api/cron/orders/route";
import { orderInput } from "@/features/orders/schema";

const id = "00000000-0000-4000-8000-000000000001";
const input = {
  offre: id,
  variante: id,
  ville: id,
  zone: id,
  cle: id,
  quantite: "2",
  total: "2360",
  nom: "Awa Test",
  telephone: "+223 70 00 00 00",
  adresse: "Hamdallaye ACI",
};
describe("saisie d'une commande", () => {
  it("accepte un formulaire complet", () => {
    expect(orderInput.parse(input)).toMatchObject({ quantite: 2, note: "" });
  });
  it.each([
    { telephone: "12" },
    { telephone: "appelez-moi 70000000" },
    { adresse: " " },
    { nom: "A" },
    { quantite: "0" },
    { total: "-1" },
    { total: "12.5" },
  ])("refuse %o", (change) => {
    expect(orderInput.safeParse({ ...input, ...change }).success).toBe(false);
  });
});
describe("expiration planifiée", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    expireOrders.mockClear();
  });
  const call = (authorization?: string) =>
    GET(
      new Request("https://example.test/api/cron/orders", {
        headers: authorization ? { authorization } : {},
      }),
    );
  it("reste fermée sans secret configuré", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call()).status).toBe(401);
    expect(expireOrders).not.toHaveBeenCalled();
  });
  it("exige le bon secret", async () => {
    vi.stubEnv("CRON_SECRET", "secret-de-test");
    expect((await call("Bearer secret-de-tesT")).status).toBe(401);
    const response = await call("Bearer secret-de-test");
    expect(await response.json()).toEqual({ expired: 2 });
  });
});
