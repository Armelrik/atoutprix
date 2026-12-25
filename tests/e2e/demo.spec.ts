import { test, expect } from "@playwright/test";
test("visite entreprise sur mobile, économie et demande préremplie", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("main").getByText("Entreprise", { exact: true }).click();
  await page.getByRole("link", { name: "Lancer la démo" }).click();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const label of [
    "Commencer la visite",
    "Suivant",
    "Comparer les offres",
    "Voir les économies",
  ]) {
    await click(label);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await expect(page.getByText("25 000 F CFA", { exact: true })).toBeVisible();
  await click("Enregistrer la comparaison");
  await page.getByText("Demander mon compte").click();
  await expect(page.getByLabel("Profil")).toHaveValue("Entreprise");
});
test("tarif fournisseur isolé et exploration particulier", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: /Fournisseur/ }).click();
  await page.getByText("Mon tarif", { exact: true }).click();
  await page.getByRole("spinbutton").fill("6000");
  await page.getByText("Voir la demande").click();
  await page.getByText("Préparer le devis").click();
  await expect(page.getByText(/615.000 F CFA/)).toBeVisible();
  await page.getByText("Simuler la réponse").click();
  await page.getByText("Changer de profil").click();
  await page.getByRole("button", { name: /Particulier/ }).click();
  await page.getByText("Passer la visite").click();
  await page.getByText("Livraison", { exact: true }).click();
  await expect(page.getByRole("spinbutton")).toHaveValue("1");
});
test("secteurs, recherche sans accents et prix livrés hors de Bamako", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: /Entreprise/ }).click();
  await page.getByRole("button", { name: "Commencer la visite" }).click();
  await page.getByLabel("Secteur").selectOption("Agriculture");
  await expect(page.getByLabel(/Référence/).locator("option")).toHaveCount(50);
  await page.getByLabel("Rechercher un produit").fill("egre");
  await expect(page.getByLabel(/Référence/).locator("option")).toHaveText([
    "Égreneuse de maïs",
  ]);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Destination").selectOption({ label: "Ségou" });
  await page.getByText(/Historique simulé/).click();
  await expect(page.locator("dd")).toHaveCount(12);
  await page.getByRole("button", { name: "Comparer les offres" }).click();
  await expect(page.getByText(/de livraison$/)).toHaveCount(4);
  await expect(page.getByText(/unité.*Ségou/)).toBeVisible();
});
test("scénario partagé et protection des outils de gestion", async ({
  page,
}) => {
  await page.goto("/demo?produit=50&quantite=20&zone=3");
  await expect(page.getByText(/Comparez les offres pour Riz/)).toBeVisible();
  await page.getByRole("button", { name: "Livraison", exact: true }).click();
  await expect(page.getByRole("spinbutton")).toHaveValue("20");
  await expect(page.getByLabel("Destination")).toHaveValue("3");
  for (const route of ["/admin/demo", "/admin/demandes"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/compte$/);
  }
});
test("la démo configure un ordinateur et ses accessoires", async ({ page }) => {
  await page.goto("/demo?profil=Entreprise");
  await page.getByRole("button", { name: "Commencer la visite" }).click();
  await page.getByLabel("Rechercher un produit").fill("ordinateur portable");
  await page.getByRole("button", { name: "16 Go", exact: true }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByText("Core i5, 16 Go, SSD 256 Go")).toBeVisible();
  await page.getByRole("button", { name: "Sacoche", exact: true }).click();
  await page.getByRole("button", { name: "Comparer les offres" }).click();
  await expect(page.getByText("Sacoche : offert").first()).toBeVisible();
  await expect(
    page.getByText(/Sacoche : .*compris dans le prix/).first(),
  ).toBeVisible();
});
