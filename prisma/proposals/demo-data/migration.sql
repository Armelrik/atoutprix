-- Isolation explicite des données de présentation, sans modifier les données existantes.
ALTER TABLE "organizations" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "cities" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "supplier_offers" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
