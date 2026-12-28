import { test, expect, type Page } from "@playwright/test";

const variantId = "00000000-0000-4000-8000-000000000001";
const cityId = "00000000-0000-4000-8000-000000000002";
const zoneId = "00000000-0000-4000-8000-000000000003";
const product = {
  id: variantId,
  name: "Ordinateur de test",
  label: "8 Go",
  unit: "Unité",
  packSize: 1,
  facets: {},
};
const offer = (
  label: string,
  total: number,
  days: number,
  lowest = false,
  accessories: string[] = [],
) => ({
  accessories,
  sample: false,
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
      json: { configured: true, items: lookup ? products : [product] },
    });
  });
  await page.route("**/api/public/guide*", (route) =>
    route.fulfill({
      json: route.request().url().includes("categorie=ordinateur")
        ? {
            category: {
              slug: "ordinateur",
              path: ["Informatique", "Ordinateurs"],
            },
            configured: true,
            truncated: false,
            items: [
              {
                ...product,
                facets: {
                  marque: ["HP"],
                  ram: ["8 Go"],
                  accessoires: ["Sacoche"],
                },
              },
              {
                ...product,
                id: cityId,
                name: "PC B",
                facets: { marque: ["HP"] },
              },
              {
                ...product,
                id: zoneId,
                name: "PC C",
                facets: { marque: ["Dell"] },
              },
            ],
          }
        : {
            configured: true,
            categories: [
              {
                slug: "informatique",
                name: "Informatique",
                count: 4,
                children: [
                  {
                    slug: "ordinateur",
                    name: "Ordinateurs",
                    count: 3,
                    children: [
                      {
                        slug: "ordinateurs-portables",
                        name: "Ordinateurs portables",
                        count: 2,
                        children: [],
                      },
                      {
                        slug: "serveurs",
                        name: "Serveurs",
                        count: 1,
                        children: [],
                      },
                    ],
                  },
                  {
                    slug: "tablette",
                    name: "Tablettes",
                    count: 1,
                    children: [],
                  },
                ],
              },
            ],
          },
    }),
  );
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
        offers: [
          offer("Offre A", 250, 3, true),
          offer("Offre B", 300, 1, false, ["Sacoche"]),
        ],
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
  await expect(page.getByText("Accessoires non précisés")).toHaveCount(1);
  await expect(page.getByText("Inclus : Sacoche")).toBeVisible();
  const bag = page.getByRole("button", { name: "Sacoche" });
  await bag.click();
  await expect(page.getByText("1 offre sur 2")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Offre A" })).toHaveCount(0);
  await bag.click();
  await expect(page.getByRole("heading", { name: "Offre A" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("des offres d’exemple sont annoncées comme fictives", async ({ page }) => {
  await mock(page);
  await page.route("**/api/public/comparison?*", (route) =>
    route.fulfill({
      json: { offers: [{ ...offer("Offre A", 250, 3, true), sample: true }] },
    }),
  );
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "1 offre d’exemple" }),
  ).toBeVisible();
  await expect(page.getByText("Exemples fictifs.")).toBeVisible();
  await expect(page.getByText("Exemple", { exact: true })).toBeVisible();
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
  await expect(page.getByRole("button", { name: /Ordinateurs/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /disponible/ })).toHaveCount(
    0,
  );
});

test("une panne se répare sans recharger la page", async ({ page }) => {
  await mock(page);
  let failing = true;
  await page.route("**/api/public/locations*", (route) =>
    failing ? route.abort() : route.fallback(),
  );
  // Le compte injoignable ne bloque pas les prix publics.
  await page.route("**/api/account/organizations", (route) => route.abort());
  await page.goto(`/comparaison?variante=${variantId}`);
  await expect(
    page.getByText("Connexion impossible.", { exact: false }),
  ).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByLabel("Ville de livraison")).toHaveValue(cityId);
});

test("recherche en étapes : type, caractéristiques, puis quantité", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/comparaison");
  // Aucune référence n'est chargée avant le premier choix.
  await expect(page.getByRole("button", { name: /Ordinateurs/ })).toBeVisible();
  await expect(page.getByText("PC B")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /portables/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Ordinateurs/ }).click();
  await expect(page.getByRole("button", { name: /portables/ })).toBeVisible();
  await page.getByRole("button", { name: "Tout voir : Ordinateurs" }).click();
  await expect(page.getByText("Informatique › Ordinateurs")).toBeVisible();
  await expect(page.getByText("3 références trouvées")).toBeVisible();
  await page.getByRole("button", { name: /^Mémoire RAM : 8 Go/ }).click();
  await expect(page.getByText("1 référence trouvée")).toBeVisible();
  await expect(
    page.getByText(/2 autres références ne précisent pas/),
  ).toBeVisible();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Ordinateur de test/ }).click();
  await expect(page.getByText(/Sacoche d’après la fiche/)).toBeVisible();
  await page.getByLabel("Quantité", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Comparer les offres" }).click();
  await expect(
    page.getByRole("heading", { name: "2 offres disponibles" }),
  ).toBeVisible();
  // Revenir au choix garde les filtres et la quantité.
  await page.getByRole("button", { name: "Changer de produit" }).click();
  await expect(page.getByText("1 référence trouvée")).toBeVisible();
  await page.getByRole("button", { name: /Ordinateur de test/ }).click();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveValue("2");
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

test("un ancien lien de type et une catégorie disparue restent utilisables", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/comparaison?famille=ordinateur");
  await expect(page.getByText("3 références trouvées")).toBeVisible();
  await page.route("**/api/public/guide?categorie=disparue", (route) =>
    route.fulfill({
      json: { configured: true, category: null, items: [], truncated: false },
    }),
  );
  await page.goto("/comparaison?categorie=disparue");
  await expect(
    page.getByRole("button", { name: /^Informatique/ }),
  ).toBeVisible();
});
