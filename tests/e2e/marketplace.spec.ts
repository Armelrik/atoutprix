import { test, expect } from "@playwright/test";
test("accueil français, catalogue vide explicite et navigation accessible", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Comparez mieux.",
  );
  await expect(page.getByText("Le catalogue se prépare.")).toBeVisible({
    timeout: 20000,
  });
  await expect(
    page.getByRole("button", { name: "Comparer les offres" }),
  ).toBeDisabled();
  await page.getByRole("link", { name: "Trouver mon meilleur prix" }).click();
  await expect(page).toHaveURL(/#comparer/);
  await page.screenshot({
    path: "test-results/accueil-desktop.png",
    fullPage: true,
  });
});
test("comparaison publique avec ville, zone et quantité", async ({ page }) => {
  const variantId = "00000000-0000-4000-8000-000000000001",
    cityId = "00000000-0000-4000-8000-000000000002",
    zoneId = "00000000-0000-4000-8000-000000000003";
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({
      json: {
        configured: true,
        products: [
          {
            id: "fixture",
            name: "Produit de test",
            variants: [
              {
                id: variantId,
                label: "Conditionnement test",
                unit: "Unité",
                packSize: 1,
              },
            ],
          },
        ],
      },
    }),
  );
  await page.route("**/api/public/locations", (route) =>
    route.fulfill({
      json: {
        configured: true,
        cities: [
          {
            id: cityId,
            name: "Ville de test",
            zones: [{ id: zoneId, name: "Zone de test" }],
          },
        ],
      },
    }),
  );
  await page.route("**/api/public/comparison?*", (route) =>
    route.fulfill({
      json: {
        offers: [
          {
            token: "opaque",
            label: "Offre A",
            currency: "XOF",
            quantity: 2,
            unitNet: "100",
            merchandiseNet: "200",
            merchandiseTax: "36",
            deliveryNet: "50",
            deliveryTax: "9",
            totalTax: "45",
            total: "295",
            deliveryMinDays: 1,
            deliveryMaxDays: 2,
            lowestPrice: true,
            fastestDelivery: true,
          },
        ],
      },
    }),
  );
  await page.goto("/#comparer");
  await page.getByLabel("Produit et conditionnement").selectOption(variantId);
  await page.getByLabel("Ville de livraison").selectOption(cityId);
  await page
    .getByLabel("Zone de livraison", { exact: true })
    .selectOption(zoneId);
  await page.getByLabel("Quantité", { exact: true }).fill("2");
  const request = page.waitForRequest((r) =>
    r.url().includes("/api/public/comparison?"),
  );
  await page.getByRole("button", { name: "Comparer les offres" }).click();
  const sent = new URL((await request).url());
  expect(sent.searchParams.get("quantity")).toBe("2");
  expect(sent.searchParams.get("zoneId")).toBe(zoneId);
  expect(sent.searchParams.has("organizationId")).toBe(false);
  await expect(
    page.getByRole("heading", { name: "Offre A Prix le plus bas" }),
  ).toBeVisible();
  await expect(
    page.getByText("TTC · 2 unité(s) · livraison incluse"),
  ).toBeVisible();
});
test("refuse les imports et tarifs professionnels sans session", async ({
  request,
}) => {
  const preview = await request.post("/api/admin/imports/preview", {
    headers: {
      origin: `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT || 3000}`,
    },
  });
  expect(preview.status()).toBe(401);
  const read = await request.get(
    "/api/admin/imports/00000000-0000-4000-8000-000000000001",
  );
  expect(read.status()).toBe(401);
  const invalid = await request.get("/api/public/comparison?quantity=-1");
  expect(invalid.status()).toBe(400);
});
test("affiche une connexion indisponible sans configuration et protège l’administration", async ({
  page,
}) => {
  await page.goto("/connexion");
  await expect(page.getByRole("status")).toContainText("configuration");
  await page.goto("/admin/imports");
  await expect(
    page.getByRole("heading", { name: "Accès administrateur requis" }),
  ).toBeVisible();
  await expect(page.getByLabel("Fichier CSV", { exact: false })).toHaveCount(0);
});
test("reste lisible sur mobile sans débordement horizontal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Le catalogue se prépare.")).toBeVisible({
    timeout: 20000,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/accueil-mobile.png",
    fullPage: true,
  });
});

test("la recherche interroge tout le catalogue et retrouve un produit absent de la liste initiale", async ({
  page,
}) => {
  const variantId = "00000000-0000-4000-8000-000000000008";
  await page.route("**/api/public/catalog*", (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    return route.fulfill({
      json: {
        configured: true,
        products:
          query === "Imprimante"
            ? [
                {
                  id: "fixture-recherche",
                  name: "Imprimante de test",
                  variants: [
                    {
                      id: variantId,
                      label: "Modèle test",
                      unit: "Unité",
                      packSize: 1,
                    },
                  ],
                },
              ]
            : [],
      },
    });
  });
  await page.goto("/");
  await expect(page.getByLabel("Rechercher un produit")).toBeVisible();
  const searched = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === "/api/public/catalog" &&
      new URL(request.url()).searchParams.get("q") === "Imprimante",
  );
  await page.getByLabel("Rechercher un produit").fill("Imprimante");
  await searched;
  await expect(
    page.getByText("1 référence trouvée", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Imprimante de test Choisir · Unité × 1" })
    .click();
  await expect(page.getByLabel("Ville de livraison")).toBeDisabled();
  await expect(page.getByLabel("Zone de livraison")).toBeDisabled();
  await expect(page.getByLabel("Produit et conditionnement")).toHaveValue(
    variantId,
  );
  await page.getByLabel("Rechercher un produit").fill("Introuvable");
  await expect(page.getByLabel("Produit et conditionnement")).toHaveValue("");
  await expect(
    page.getByRole("option", {
      name: "Aucun produit ne correspond à votre recherche",
    }),
  ).toBeAttached();
});

test("les nouveaux endpoints catalogue restent privés", async ({ request }) => {
  const id = "00000000-0000-4000-8000-000000000001";
  for (const path of [
    "/api/admin/imports",
    `/api/admin/imports/${id}/rows/${id}/candidates`,
    `/api/admin/imports/${id}/source`,
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  for (const path of ["mapping", "review", "apply", `rows/${id}/resolution`]) {
    const response = await request.post(`/api/admin/imports/${id}/${path}`, {
      headers: {
        origin: `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT || 3000}`,
      },
      data: {},
    });
    expect(response.status()).toBe(401);
  }
  const foreign = await request.post(`/api/admin/imports/${id}/apply`, {
    headers: { origin: "https://example.test" },
    data: {},
  });
  expect(foreign.status()).toBe(403);
});

test("la recherche d’accueil transmet le besoin au comparateur", async ({
  page,
}) => {
  const variantId = "00000000-0000-4000-8000-000000000021";
  await page.route("**/api/public/catalog*", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q");
    return route.fulfill({
      json: {
        configured: true,
        products:
          q === "Papier A4"
            ? [
                {
                  id: "fixture-hero",
                  name: "Papier A4 de test",
                  variants: [
                    {
                      id: variantId,
                      label: "Ramette",
                      unit: "ramette",
                      packSize: 1,
                    },
                  ],
                },
              ]
            : [],
      },
    });
  });
  await page.goto("/");
  await page.getByLabel("Que recherchez-vous ?").fill("Papier A4");
  await page
    .getByRole("button", { name: "Rechercher dans le catalogue", exact: true })
    .click();
  await expect(page.getByLabel("Rechercher un produit")).toHaveValue(
    "Papier A4",
  );
  await expect(
    page.getByRole("option", {
      name: "Papier A4 de test · Ramette · ramette × 1",
    }),
  ).toBeAttached();
  await page.getByLabel("Produit et conditionnement").selectOption(variantId);
  await page.getByRole("button", { name: "Ordinateur", exact: true }).click();
  await expect(page.getByLabel("Rechercher un produit")).toHaveValue(
    "Ordinateur",
  );
  await expect(page.getByLabel("Produit et conditionnement")).toHaveValue("");
});

test("le pays se synchronise, persiste et renouvelle les destinations", async ({
  page,
}) => {
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({ json: { configured: true, products: [] } }),
  );
  await page.route("**/api/public/locations*", (route) =>
    route.fulfill({ json: { configured: true, cities: [] } }),
  );
  await page.goto("/");
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("ML");
  const requested = page.waitForRequest((r) =>
    r.url().includes("/api/public/locations?country=SN"),
  );
  await page.getByLabel("Pays — en-tête").selectOption("SN");
  await requested;
  await expect(page.getByLabel("Pays — pied de page")).toHaveValue("SN");
  await expect(
    page.getByRole("status").filter({ hasText: "Aucune ville de livraison" }),
  ).toContainText("Sénégal");
  await page.reload();
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("SN");
  await page.getByLabel("Pays — pied de page").selectOption("CI");
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("CI");
  await expect(page.getByLabel("Ville de livraison")).toHaveValue("");
});
test("marges de portable et espaces de compte protégés", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const box = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(60);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/compte");
  await expect(
    page.getByText("Connectez-vous pour accéder à votre espace."),
  ).toBeVisible();
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Accès administrateur requis" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Gérer les imports CSV" }),
  ).toHaveCount(0);
});

test("sélectionne Bamako par défaut et conserve le changement de ville pendant la recherche", async ({
  page,
}) => {
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({ json: { configured: true, products: [] } }),
  );
  await page.route("**/api/public/locations", (route) =>
    route.fulfill({
      json: {
        configured: true,
        cities: [
          {
            id: "00000000-0000-4000-8000-000000000011",
            name: "Bamako",
            zones: [],
          },
          {
            id: "00000000-0000-4000-8000-000000000012",
            name: "Sikasso",
            zones: [],
          },
        ],
      },
    }),
  );
  await page.goto("/comparaison");
  const city = page.getByLabel("Ville de livraison");
  await expect(city).toHaveValue("00000000-0000-4000-8000-000000000011");
  await expect(page.getByLabel("Zone de livraison")).toBeDisabled();
  await city.selectOption("00000000-0000-4000-8000-000000000012");
  await page.getByLabel("Rechercher un produit").fill("HP");
  await expect(
    page.getByText("Recherche en cours…", { exact: true }).first(),
  ).not.toBeVisible();
  await expect(city).toHaveValue("00000000-0000-4000-8000-000000000012");
});

test("les espaces entreprise et leurs API exigent une session", async ({
  page,
  request,
}) => {
  await page.goto("/entreprise");
  await expect(
    page.getByRole("heading", { name: "Mes entreprises" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: "Se connecter pour accéder aux entreprises",
    }),
  ).toBeVisible();
  for (const path of [
    "/api/organizations",
    "/api/organizations/20000000-0000-4000-8000-000000000001",
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Connexion requise" });
  }
  await page.goto("/admin/entreprises");
  await expect(
    page.getByText("Accès réservé aux opérateurs autorisés", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Créer l’entreprise" }),
  ).toHaveCount(0);
});

test("présélectionne la zone unique d’une ville et laisse choisir sinon", async ({
  page,
}) => {
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({ json: { configured: true, products: [] } }),
  );
  await page.route("**/api/public/locations", (route) =>
    route.fulfill({
      json: {
        configured: true,
        cities: [
          {
            id: "00000000-0000-4000-8000-000000000021",
            name: "Bamako",
            zones: [
              {
                id: "00000000-0000-4000-8000-000000000031",
                name: "Toute la ville",
              },
            ],
          },
          {
            id: "00000000-0000-4000-8000-000000000022",
            name: "Ségou",
            zones: [
              { id: "00000000-0000-4000-8000-000000000032", name: "Centre" },
              { id: "00000000-0000-4000-8000-000000000033", name: "Pélengana" },
            ],
          },
        ],
      },
    }),
  );
  await page.goto("/comparaison");
  const city = page.getByLabel("Ville de livraison");
  const zone = page.getByLabel("Zone de livraison");
  await expect(city).toHaveValue("00000000-0000-4000-8000-000000000021");
  await expect(zone).toBeEnabled();
  await expect(zone).toHaveValue("00000000-0000-4000-8000-000000000031");
  await city.selectOption("00000000-0000-4000-8000-000000000022");
  await expect(zone).toHaveValue("");
  await city.selectOption("00000000-0000-4000-8000-000000000021");
  await expect(zone).toHaveValue("00000000-0000-4000-8000-000000000031");
});

test("les listes de besoins restent privées sans session", async ({
  page,
  request,
}) => {
  const base =
    "/api/organizations/20000000-0000-4000-8000-000000000001/requests";
  for (const path of [
    base,
    base + "/reference",
    base + "/20000000-0000-4000-8000-000000000002",
  ]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Connexion requise" });
  }
  await page.goto("/entreprise/20000000-0000-4000-8000-000000000001/besoins");
  await expect(
    page.getByRole("heading", { name: "Listes de besoins" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Connexion requise");
  await expect(
    page.getByRole("button", { name: "Enregistrer le brouillon" }),
  ).toHaveCount(0);
});

test("la politique CSP bloquante ne signale aucune violation", async ({
  page,
}) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Report Only/i.test(message.text()))
      violations.push(message.text());
  });
  for (const path of ["/", "/catalogue", "/comparaison", "/connexion"]) {
    const response = await page.goto(path);
    expect(response?.headers()["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    await page.waitForLoadState("networkidle");
  }
  expect(violations).toEqual([]);
  const report = await page.request.post("/api/csp-report", {
    headers: { "content-type": "application/csp-report" },
    data: JSON.stringify({
      "csp-report": { "violated-directive": "img-src", "blocked-uri": "data" },
    }),
  });
  expect(report.status()).toBe(204);
});

test("robots, plan du site et pages d'administration du jalon 1", async ({
  page,
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Sitemap:");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain("/catalogue</loc>");
  // La page est diffusée en streaming (loading.tsx) : Next garde le statut 200
  // et ajoute noindex. Les robots reçoivent un 404 (métadonnées bloquantes).
  await page.goto("/catalogue/reference-inexistante");
  await expect(
    page.getByRole("heading", { name: "Page introuvable" }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
    "content",
    /noindex/,
  );
  for (const [path, text] of [
    ["/admin/offres/import", "Accès réservé aux comptes autorisés"],
    ["/admin/acheteurs", "Accès réservé aux opérateurs habilités"],
  ]) {
    await page.goto(path);
    await expect(page.getByText(text)).toBeVisible();
  }
  const anonymous = await request.post("/api/admin/offer-imports", {
    headers: { origin: new URL(page.url()).origin },
    multipart: { mode: "preview", organizationId: "x" },
  });
  expect(anonymous.status()).toBe(401);
});

test("les devis restent privés et inactifs sans activation", async ({
  page,
  request,
}) => {
  const org = "00000000-0000-4000-8000-000000000001";
  await page.goto(`/entreprise/${org}/devis`);
  await expect(page.getByText("Les devis sont en préparation.")).toBeVisible();
  const base = `/api/organizations/${org}/requests/00000000-0000-4000-8000-000000000002/quotes`;
  expect((await request.get(base)).status()).toBe(401);
  expect((await request.get(`${base}/dossiers/${org}`)).status()).toBe(401);
});

test("la fiche produit présélectionne sa variante dans le comparateur", async ({
  page,
}) => {
  const variantId = "00000000-0000-4000-8000-0000000000c1";
  const requested: string[] = [];
  await page.route("**/api/public/catalog*", (route) => {
    const url = new URL(route.request().url());
    requested.push(url.search);
    const pinned = url.searchParams.get("variantId") === variantId;
    return route.fulfill({
      json: {
        configured: true,
        products: pinned
          ? [
              {
                id: "fiche",
                name: "Produit de la fiche",
                variants: [
                  {
                    id: variantId,
                    label: "Variante fiche",
                    unit: "Unité",
                    packSize: 1,
                  },
                ],
              },
            ]
          : [
              {
                id: "autre",
                name: "Autre produit",
                variants: [
                  {
                    id: "00000000-0000-4000-8000-0000000000c2",
                    label: "Autre",
                    unit: "Unité",
                    packSize: 1,
                  },
                ],
              },
            ],
      },
    });
  });
  await page.goto(`/comparaison?variante=${variantId}`);
  const select = page.getByLabel("Produit et conditionnement");
  await expect(select).toHaveValue(variantId);
  // La recherche générale suivante ne fait pas disparaître la fiche d'origine.
  await expect(
    select.locator("option", { hasText: "Autre produit" }),
  ).toHaveCount(1);
  await expect(select).toHaveValue(variantId);
  expect(requested[0]).toContain(`variantId=${variantId}`);
  // Une saisie libre retire la présélection.
  await page.getByLabel("Rechercher un produit").fill("autre");
  await expect(select).toHaveValue("");
  await expect(
    select.locator("option", { hasText: "Produit de la fiche" }),
  ).toHaveCount(0);
  // Paramètre invalide : aucune requête ciblée.
  requested.length = 0;
  await page.goto("/comparaison?variante=pas-un-uuid");
  await expect(select).toHaveValue("");
  expect(requested.every((q) => !q.includes("variantId"))).toBe(true);
});
