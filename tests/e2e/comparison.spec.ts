import { test, expect, type Page } from "@playwright/test";

const variantId = "00000000-0000-4000-8000-000000000001";
const cityId = "00000000-0000-4000-8000-000000000002";
const zoneId = "00000000-0000-4000-8000-000000000003";
const variant = { id: variantId, label: "8 Go", unit: "Unité", packSize: 1 };
const product = { id: "p", name: "Ordinateur de test", variants: [variant] };
const offer = (label: string, total: number, days: number, lowest = false) => ({
  token: label,
  label,
  currency: "XOF",
  quantity: 2,
  unitNet: "100",
  merchandiseNet: "200",
  merchandiseTax: "0",
  deliveryNet: String(total - 200),
  deliveryTax: "0",
  totalTax: "0",
  total: String(total),
  deliveryMinDays: 1,
  deliveryMaxDays: days,
  lowestPrice: lowest,
  fastestDelivery: days === 1,
});

async function mock(page: Page, products: object[] = [product]) {
  await page.route("**/api/public/catalog?*", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const lookup = params.has("produit") || params.has("variante");
    return route.fulfill({
      json: { configured: true, products: lookup ? products : [product] },
    });
  });
  await page.route("**/api/public/locations*", (route) =>
    route.fulfill({
      json: {
        configured: true,
        cities: [
          { id: cityId, name: "Bamako", zones: [{ id: zoneId, name: "ACI" }] },
        ],
      },
    }),
  );
  await page.route("**/api/public/comparison?*", (route) =>
    route.fulfill({
      json: {
        offers: [offer("Offre A", 250, 3, true), offer("Offre B", 300, 1)],
      },
    }),
  );
}
const link = `/comparaison?variante=${variantId}&ville=${cityId}&zone=${zoneId}&quantite=2`;

test("la recherche de l’accueil ouvre le comparateur prérempli", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/");
  await page.getByLabel("Produit à comparer").fill("ordinateur");
  await page.getByRole("button", { name: "Comparer", exact: true }).click();
  await expect(page).toHaveURL("/comparaison?q=ordinateur");
  await expect(page.getByLabel("Rechercher un produit")).toHaveValue(
    "ordinateur",
  );
});

test("un lien complet rejoue la comparaison, y compris sur mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "2 offres disponibles" }),
  ).toBeVisible();
  await expect(
    page.getByText("Ordinateur de test × 2 · Bamako, ACI · tarifs publics"),
  ).toBeVisible();
  await expect(page.getByText(/par rapport à la moins chère/)).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("la fiche d’un produit à variante unique le présélectionne", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/comparaison?produit=ordinateur-de-test");
  await expect(
    page.getByRole("button", { name: "Changer de produit" }),
  ).toBeVisible();
  await expect(page.getByText("Ordinateur de test")).toBeVisible();
});

test("un produit retiré du catalogue laisse choisir une autre référence", async ({
  page,
}) => {
  await mock(page, []);
  await page.goto(link);
  await expect(
    page.getByText("Ce produit n’est plus proposé au catalogue.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Ordinateur de test/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /disponible/ })).toHaveCount(
    0,
  );
});

test("une panne se répare sans recharger et la comparaison exige un produit", async ({
  page,
}) => {
  await mock(page);
  let failing = true;
  await page.route("**/api/public/locations*", (route) =>
    failing ? route.abort() : route.fallback(),
  );
  // Le compte injoignable ne bloque pas les prix publics.
  await page.route("**/api/account/organizations", (route) => route.abort());
  await page.goto("/comparaison");
  await expect(
    page.getByText("Connexion impossible.", { exact: false }),
  ).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByLabel("Ville de livraison")).toHaveValue(cityId);
  await page.getByRole("button", { name: "Comparer les offres" }).click();
  await expect(
    page.getByText("Choisissez un produit dans la liste"),
  ).toBeVisible();
});

test("un lien professionnel sans droit affiche les prix publics et le dit", async ({
  page,
}) => {
  await mock(page);
  const sent = page.waitForRequest((r) =>
    r.url().includes("/api/public/comparison?"),
  );
  await page.goto(`${link}&entreprise=${variantId}`);
  expect(new URL((await sent).url()).searchParams.get("buyerType")).toBe(
    "PUBLIC",
  );
  await expect(
    page.getByText("Les prix publics sont affichés.", { exact: false }),
  ).toBeVisible();
});

test("l’ancien second comparateur mène au parcours unique", async ({
  page,
}) => {
  await page.goto("/demo/instat");
  await expect(page).toHaveURL(/\/comparaison$/);
});
