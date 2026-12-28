import { test, expect } from "@playwright/test";
test("accueil français, catalogue vide explicite et navigation accessible", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Comparez mieux.",
  );
  await page.screenshot({
    path: "test-results/accueil-desktop.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Voir le comparateur" }).click();
  await expect(page).toHaveURL(/\/comparaison$/);
  await expect(page.getByText("Le catalogue se prépare.")).toBeVisible({
    timeout: 20000,
  });
  await expect(
    page.getByRole("button", { name: "Comparer les offres" }),
  ).toHaveCount(0);
});
test("comparaison publique avec ville, zone et quantité", async ({ page }) => {
  const variantId = "00000000-0000-4000-8000-000000000001",
    cityId = "00000000-0000-4000-8000-000000000002",
    zoneId = "00000000-0000-4000-8000-000000000003";
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({
      json: {
        configured: true,
        items: [
          {
            id: variantId,
            name: "Produit de test",
            label: "Conditionnement test",
            unit: "Unité",
            packSize: 1,
            facets: {},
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
            accessories: [],
            sample: false,
          },
        ],
      },
    }),
  );
  await page.goto("/comparaison");
  // La dernière étape attend le choix d'une référence.
  await expect(page.getByLabel("Ville de livraison")).toHaveCount(0);
  await page.getByLabel("Rechercher un produit").fill("test");
  await page
    .getByRole("button", { name: "Produit de test Conditionnement test" })
    .click();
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
  // L'adresse porte la comparaison : la recharger la rejoue.
  await expect(page).toHaveURL(
    `/comparaison?variante=${variantId}&ville=${cityId}&zone=${zoneId}&quantite=2`,
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "1 offre disponible" }),
  ).toBeVisible();
  await expect(page.getByLabel("Quantité", { exact: true })).toHaveValue("2");
  // Changer un critère retire les offres devenues fausses.
  await page.getByLabel("Quantité", { exact: true }).fill("3");
  await expect(page.getByRole("heading", { name: /disponible/ })).toHaveCount(
    0,
  );
  // Le lien de navigation repart d'une comparaison vierge.
  await page
    .getByRole("navigation", { name: "Navigation principale" })
    .getByRole("link", { name: "Comparer les prix" })
    .click();
  await expect(page).toHaveURL(/\/comparaison$/);
  await expect(page.getByLabel("Rechercher un produit")).toBeVisible();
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
  await expect(
    page.getByRole("link", { name: "Lancer la démo" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  // Y compris pendant l'animation de l'étiquette.
  await page
    .getByRole("main")
    .getByText("Fournisseur", { exact: true })
    .click();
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
        items:
          query === "Imprimante"
            ? [
                {
                  id: variantId,
                  name: "Imprimante de test",
                  label: "Modèle test",
                  unit: "Unité",
                  packSize: 1,
                  facets: {},
                },
              ]
            : [],
      },
    });
  });
  await page.goto("/comparaison");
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
    .getByRole("button", { name: "Imprimante de test Modèle test · Unité × 1" })
    .click();
  await expect(page.getByLabel("Ville de livraison")).toBeDisabled();
  await expect(page.getByLabel("Zone de livraison")).toBeDisabled();
  await expect(page.getByLabel("Rechercher un produit")).toHaveCount(0);
  await page.getByRole("button", { name: "Changer de produit" }).click();
  await expect(page.getByRole("heading", { name: "Produit" })).toBeFocused();
  await page.getByLabel("Rechercher un produit").fill("Introuvable");
  await expect(
    page.getByText("Aucun produit ne correspond à votre recherche", {
      exact: false,
    }),
  ).toBeVisible();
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

test("l’accueil s’adapte au profil et transmet ce choix à la démo et au compte", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const title = page.getByRole("heading", { level: 1 });
  const account = main.getByRole("link", { name: "Créer un compte" });
  const demo = main.getByRole("link", { name: "Lancer la démo" });
  for (const [identity, role, heading, profile] of [
    ["Particulier", "Client", "Comparez mieux.", "Particulier"],
    ["Entreprise", "Client", "Achetez en équipe.", "Entreprise"],
    ["Entreprise", "Fournisseur", "Vendez plus loin.", "Fournisseur"],
    ["Particulier", "Fournisseur", "Votre étal", "Fournisseur"],
  ]) {
    await main.getByText(identity, { exact: true }).click();
    await main.getByText(role, { exact: true }).click();
    await expect(page.getByRole("radio", { name: identity })).toBeChecked();
    await expect(page.getByRole("radio", { name: role })).toBeChecked();
    await expect(title).toContainText(heading);
    await expect(account).toHaveAttribute("href", `/demande?profil=${profile}`);
    await expect(demo).toHaveAttribute("href", `/demo?profil=${profile}`);
  }
  // La navigation suit le profil, y compris sur une autre page.
  const header = page.getByRole("banner");
  const join = header.getByRole("link", { name: "Devenir fournisseur" });
  await expect(join).toHaveAttribute("href", "/demande?profil=Fournisseur");
  await expect(
    header.getByRole("link", { name: "Comparer les prix" }),
  ).toHaveCount(0);
  await page.goto("/catalogue");
  await expect(join).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("radio", { name: "Fournisseur" })).toBeChecked();
  await main.getByText("Entreprise", { exact: true }).click();
  await main.getByText("Client", { exact: true }).click();
  await expect(
    header.getByRole("link", { name: "Espace entreprise" }),
  ).toBeVisible();
  await main.getByText("Fournisseur", { exact: true }).click();
  await demo.click();
  await expect(page.getByText("Fournisseur · Bati Express")).toBeVisible();
});

test("le carrousel d’annonces se pilote et n’expose que l’annonce affichée", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "À la une" });
  await expect(
    carousel
      .locator("article:not([inert])")
      .getByRole("link", { name: "Ouvrir le catalogue" }),
  ).toBeVisible();
  await expect(carousel.locator("article:not([inert])")).toHaveCount(1);
  await carousel.getByRole("button", { name: "Annonce suivante" }).click();
  await expect(
    carousel
      .locator("article:not([inert])")
      .getByRole("link", { name: "Devenir annonceur" }),
  ).toBeVisible();
  await expect(carousel.locator("article:not([inert])")).toHaveCount(1);
  await carousel.getByRole("button", { name: "Annonce précédente" }).click();
  await carousel.getByRole("button", { name: "Annonce précédente" }).click();
  await expect(carousel.getByText("3 / 3")).toBeVisible();
  await carousel.getByRole("button", { name: "Arrêter le défilement" }).click();
  await expect(
    carousel.getByRole("button", { name: "Relancer le défilement" }),
  ).toBeVisible();
});

test("le pays se synchronise, persiste et renouvelle les destinations", async ({
  page,
}) => {
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({
      json: {
        configured: true,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000041",
            name: "Produit de test",
            label: "Base",
            unit: "Unité",
            packSize: 1,
            facets: {},
          },
        ],
      },
    }),
  );
  await page.route("**/api/public/locations*", (route) =>
    route.fulfill({ json: { configured: true, cities: [] } }),
  );
  await page.goto("/");
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("ML");
  await page.getByLabel("Pays — en-tête").selectOption("SN");
  await expect(page.getByLabel("Pays — pied de page")).toHaveValue("SN");
  await page.reload();
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("SN");
  await page.getByLabel("Pays — pied de page").selectOption("CI");
  await expect(page.getByLabel("Pays — en-tête")).toHaveValue("CI");
  // Le choix fait sur l'accueil s'applique au comparateur.
  const requested = page.waitForRequest((r) =>
    r.url().includes("/api/public/locations?country=CI"),
  );
  await page.goto("/comparaison");
  await requested;
  await expect(
    page.getByRole("status").filter({ hasText: "Aucune ville de livraison" }),
  ).toContainText("Côte d’Ivoire");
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

test("sélectionne Bamako par défaut et conserve le changement de ville quand le produit change", async ({
  page,
}) => {
  await page.route("**/api/public/catalog*", (route) =>
    route.fulfill({
      json: {
        configured: true,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000041",
            name: "Produit de test",
            label: "Base",
            unit: "Unité",
            packSize: 1,
            facets: {},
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
  await page.goto("/comparaison?variante=00000000-0000-4000-8000-000000000041");
  const city = page.getByLabel("Ville de livraison");
  await expect(city).toHaveValue("00000000-0000-4000-8000-000000000011");
  await expect(page.getByLabel("Zone de livraison")).toBeDisabled();
  await city.selectOption("00000000-0000-4000-8000-000000000012");
  await page.getByRole("button", { name: "Changer de produit" }).click();
  await page.getByLabel("Rechercher un produit").fill("HP");
  await page.getByRole("button", { name: /Produit de test/ }).click();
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
    route.fulfill({
      json: {
        configured: true,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000041",
            name: "Produit de test",
            label: "Base",
            unit: "Unité",
            packSize: 1,
            facets: {},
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
  await page.goto("/comparaison?variante=00000000-0000-4000-8000-000000000041");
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
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Connexion requise",
  );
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

test("la page fournisseur mène à la demande et au modèle Excel", async ({
  page,
  request,
}) => {
  await page.goto("/devenir-fournisseur");
  await expect(
    page.getByRole("link", { name: "Envoyer ma demande" }),
  ).toHaveAttribute("href", "/demande?profil=Fournisseur");
  const file = await page
    .getByRole("link", { name: "Télécharger le modèle Excel" })
    .getAttribute("href");
  expect((await request.get(file!)).status()).toBe(200);
  // Aperçu du lien partagé.
  const image = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  const response = await request.get(new URL(image!).pathname);
  expect(response.headers()["content-type"]).toContain("image/png");
});
