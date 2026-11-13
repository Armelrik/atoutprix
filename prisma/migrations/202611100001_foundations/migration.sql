-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SupplierStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PriceAudience" AS ENUM ('PUBLIC', 'PROFESSIONAL');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PREVIEW', 'READY', 'REJECTED');

-- CreateEnum
CREATE TYPE "ImportRowStatus" AS ENUM ('VALID', 'DUPLICATE', 'REVIEW', 'REJECTED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMPTZ(3),
    "image" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expires" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMPTZ(3) NOT NULL
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "legalName" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "countryCode" CHAR(2) NOT NULL DEFAULT 'ML',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "platform" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "member_roles" (
    "memberId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "member_roles_pkey" PRIMARY KEY ("memberId","roleId")
);

-- CreateTable
CREATE TABLE "platform_user_roles" (
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "platform_user_roles_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "supplier_profiles" (
    "organizationId" UUID NOT NULL,
    "status" "SupplierStatus" NOT NULL DEFAULT 'PENDING',
    "approvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "supplier_profiles_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "buyer_profiles" (
    "organizationId" UUID NOT NULL,
    "professionalVerifiedAt" TIMESTAMPTZ(3),

    CONSTRAINT "buyer_profiles_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "countries" (
    "code" CHAR(2) NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" UUID NOT NULL,
    "countryCode" CHAR(2) NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" UUID NOT NULL,
    "cityId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "parentId" UUID,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brands" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,

    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" UUID NOT NULL,
    "brandId" UUID,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "packSize" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_identifiers" (
    "id" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "product_identifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attributes" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "product_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attribute_values" (
    "variantId" UUID NOT NULL,
    "attributeId" UUID NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "product_attribute_values_pkey" PRIMARY KEY ("variantId","attributeId")
);

-- CreateTable
CREATE TABLE "supplier_offers" (
    "id" UUID NOT NULL,
    "publicToken" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "supplierSku" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "supplier_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_offer_prices" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "cityId" UUID NOT NULL,
    "audience" "PriceAudience" NOT NULL DEFAULT 'PUBLIC',
    "currency" CHAR(3) NOT NULL DEFAULT 'XOF',
    "minQuantity" INTEGER NOT NULL DEFAULT 1,
    "maxQuantity" INTEGER,
    "unitNet" DECIMAL(20,6) NOT NULL,
    "taxRate" DECIMAL(9,6) NOT NULL,
    "validFrom" TIMESTAMPTZ(3) NOT NULL,
    "validUntil" TIMESTAMPTZ(3),

    CONSTRAINT "supplier_offer_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_inventory" (
    "offerId" UUID NOT NULL,
    "onHand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "supplier_inventory_pkey" PRIMARY KEY ("offerId")
);

-- CreateTable
CREATE TABLE "supplier_delivery_rules" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "zoneId" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "currency" CHAR(3) NOT NULL DEFAULT 'XOF',
    "fixedNet" DECIMAL(20,6) NOT NULL,
    "perUnitNet" DECIMAL(20,6) NOT NULL,
    "taxRate" DECIMAL(9,6) NOT NULL,
    "minDays" INTEGER NOT NULL,
    "maxDays" INTEGER NOT NULL,

    CONSTRAINT "supplier_delivery_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_history" (
    "id" UUID NOT NULL,
    "offerId" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,
    "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "mappingVersion" TEXT NOT NULL,
    "mapping" JSONB NOT NULL,
    "analysis" JSONB NOT NULL,
    "status" "ImportStatus" NOT NULL DEFAULT 'PREVIEW',
    "createdById" UUID NOT NULL,
    "reviewedById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_rows" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "raw" JSONB NOT NULL,
    "normalized" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "status" "ImportRowStatus" NOT NULL,
    "issues" JSONB NOT NULL,

    CONSTRAINT "import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_documents" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "year" INTEGER,
    "objectKey" TEXT,

    CONSTRAINT "source_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_catalog_entries" (
    "id" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "sheet" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "groupCodeRaw" TEXT,
    "itemCodeRaw" TEXT,
    "designationRaw" TEXT NOT NULL,
    "unitRaw" TEXT,
    "context" JSONB NOT NULL,
    "variantId" UUID,

    CONSTRAINT "source_catalog_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reference_price_observations" (
    "id" UUID NOT NULL,
    "entryId" UUID NOT NULL,
    "cityId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "minimum" DECIMAL(20,6) NOT NULL,
    "mean" DECIMAL(20,6) NOT NULL,
    "maximum" DECIMAL(20,6) NOT NULL,
    "validated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "reference_price_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_windows" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_limit_windows_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "accounts_userId_idx" ON "accounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_providerAccountId_key" ON "accounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_sessionToken_key" ON "sessions"("sessionToken");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_countryCode_registrationNumber_key" ON "organizations"("countryCode", "registrationNumber");

-- CreateIndex
CREATE INDEX "organization_members_userId_active_idx" ON "organization_members"("userId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_organizationId_userId_key" ON "organization_members"("organizationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE INDEX "role_permissions_permissionId_idx" ON "role_permissions"("permissionId");

-- CreateIndex
CREATE INDEX "member_roles_roleId_idx" ON "member_roles"("roleId");

-- CreateIndex
CREATE INDEX "platform_user_roles_roleId_idx" ON "platform_user_roles"("roleId");

-- CreateIndex
CREATE INDEX "supplier_profiles_status_idx" ON "supplier_profiles"("status");

-- CreateIndex
CREATE INDEX "cities_active_name_idx" ON "cities"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "cities_countryCode_code_key" ON "cities"("countryCode", "code");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zones_cityId_code_key" ON "delivery_zones"("cityId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zones_id_cityId_key" ON "delivery_zones"("id", "cityId");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "categories_parentId_idx" ON "categories"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "brands_slug_key" ON "brands"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE INDEX "products_categoryId_active_idx" ON "products"("categoryId", "active");

-- CreateIndex
CREATE INDEX "products_brandId_idx" ON "products"("brandId");

-- CreateIndex
CREATE INDEX "products_active_name_idx" ON "products"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "product_images_productId_position_key" ON "product_images"("productId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_productId_active_idx" ON "product_variants"("productId", "active");

-- CreateIndex
CREATE INDEX "product_identifiers_variantId_idx" ON "product_identifiers"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "product_identifiers_kind_scope_value_key" ON "product_identifiers"("kind", "scope", "value");

-- CreateIndex
CREATE UNIQUE INDEX "product_attributes_key_key" ON "product_attributes"("key");

-- CreateIndex
CREATE INDEX "product_attribute_values_attributeId_value_idx" ON "product_attribute_values"("attributeId", "value");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_offers_publicToken_key" ON "supplier_offers"("publicToken");

-- CreateIndex
CREATE INDEX "supplier_offers_variantId_active_idx" ON "supplier_offers"("variantId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_offers_organizationId_supplierSku_key" ON "supplier_offers"("organizationId", "supplierSku");

-- CreateIndex
CREATE INDEX "supplier_offer_prices_offerId_cityId_audience_minQuantity_v_idx" ON "supplier_offer_prices"("offerId", "cityId", "audience", "minQuantity", "validFrom");

-- CreateIndex
CREATE INDEX "supplier_offer_prices_cityId_idx" ON "supplier_offer_prices"("cityId");

-- CreateIndex
CREATE INDEX "supplier_delivery_rules_zoneId_active_idx" ON "supplier_delivery_rules"("zoneId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_delivery_rules_offerId_zoneId_key" ON "supplier_delivery_rules"("offerId", "zoneId");

-- CreateIndex
CREATE INDEX "price_history_offerId_changedAt_idx" ON "price_history"("offerId", "changedAt");

-- CreateIndex
CREATE INDEX "import_batches_status_createdAt_idx" ON "import_batches"("status", "createdAt");

-- CreateIndex
CREATE INDEX "import_batches_createdById_idx" ON "import_batches"("createdById");

-- CreateIndex
CREATE INDEX "import_batches_reviewedById_idx" ON "import_batches"("reviewedById");

-- CreateIndex
CREATE UNIQUE INDEX "import_batches_sha256_mappingVersion_key" ON "import_batches"("sha256", "mappingVersion");

-- CreateIndex
CREATE INDEX "import_rows_batchId_status_idx" ON "import_rows"("batchId", "status");

-- CreateIndex
CREATE INDEX "import_rows_fingerprint_idx" ON "import_rows"("fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "import_rows_batchId_rowNumber_key" ON "import_rows"("batchId", "rowNumber");

-- CreateIndex
CREATE UNIQUE INDEX "source_documents_sha256_key" ON "source_documents"("sha256");

-- CreateIndex
CREATE INDEX "source_catalog_entries_variantId_idx" ON "source_catalog_entries"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "source_catalog_entries_documentId_sheet_rowNumber_key" ON "source_catalog_entries"("documentId", "sheet", "rowNumber");

-- CreateIndex
CREATE INDEX "reference_price_observations_cityId_year_validated_idx" ON "reference_price_observations"("cityId", "year", "validated");

-- CreateIndex
CREATE INDEX "reference_price_observations_entryId_idx" ON "reference_price_observations"("entryId");

-- CreateIndex
CREATE INDEX "audit_logs_entityId_createdAt_idx" ON "audit_logs"("entityId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_createdAt_idx" ON "audit_logs"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "rate_limit_windows_expiresAt_idx" ON "rate_limit_windows"("expiresAt");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_roles" ADD CONSTRAINT "member_roles_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_roles" ADD CONSTRAINT "member_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_user_roles" ADD CONSTRAINT "platform_user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_user_roles" ADD CONSTRAINT "platform_user_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buyer_profiles" ADD CONSTRAINT "buyer_profiles_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cities" ADD CONSTRAINT "cities_countryCode_fkey" FOREIGN KEY ("countryCode") REFERENCES "countries"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zones" ADD CONSTRAINT "delivery_zones_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_identifiers" ADD CONSTRAINT "product_identifiers_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "product_attributes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_offers" ADD CONSTRAINT "supplier_offers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_offers" ADD CONSTRAINT "supplier_offers_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_offer_prices" ADD CONSTRAINT "supplier_offer_prices_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "supplier_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_offer_prices" ADD CONSTRAINT "supplier_offer_prices_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_inventory" ADD CONSTRAINT "supplier_inventory_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "supplier_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_delivery_rules" ADD CONSTRAINT "supplier_delivery_rules_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "supplier_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_delivery_rules" ADD CONSTRAINT "supplier_delivery_rules_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "delivery_zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "supplier_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_catalog_entries" ADD CONSTRAINT "source_catalog_entries_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "source_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "source_catalog_entries" ADD CONSTRAINT "source_catalog_entries_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reference_price_observations" ADD CONSTRAINT "reference_price_observations_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "source_catalog_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reference_price_observations" ADD CONSTRAINT "reference_price_observations_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Invariants métier non exprimables dans le schéma Prisma.
ALTER TABLE supplier_offer_prices ADD CONSTRAINT offer_price_amounts CHECK (
  "unitNet" >= 0 AND "taxRate" BETWEEN 0 AND 1 AND "minQuantity" > 0
  AND ("maxQuantity" IS NULL OR "maxQuantity" >= "minQuantity")
  AND ("validUntil" IS NULL OR "validUntil" > "validFrom")
  AND currency ~ '^[A-Z]{3}$'
);
ALTER TABLE supplier_inventory ADD CONSTRAINT inventory_available CHECK (
  "onHand" >= 0 AND reserved >= 0 AND reserved <= "onHand"
);
ALTER TABLE supplier_delivery_rules ADD CONSTRAINT delivery_amounts CHECK (
  "fixedNet" >= 0 AND "perUnitNet" >= 0 AND "taxRate" BETWEEN 0 AND 1
  AND "minDays" >= 0 AND "maxDays" >= "minDays" AND currency ~ '^[A-Z]{3}$'
);
ALTER TABLE product_variants ADD CONSTRAINT variant_pack_size CHECK ("packSize" > 0);
ALTER TABLE categories ADD CONSTRAINT category_not_self CHECK ("parentId" IS DISTINCT FROM id);
ALTER TABLE import_rows ADD CONSTRAINT positive_import_row CHECK ("rowNumber" > 0);
ALTER TABLE source_catalog_entries ADD CONSTRAINT positive_source_row CHECK ("rowNumber" > 0);
ALTER TABLE reference_price_observations ADD CONSTRAINT validated_reference_order CHECK (
  NOT validated OR (minimum >= 0 AND minimum <= mean AND mean <= maximum)
);
ALTER TABLE import_batches ADD CONSTRAINT reviewed_import CHECK (
  (status = 'PREVIEW' AND "reviewedAt" IS NULL AND "reviewedById" IS NULL)
  OR (status <> 'PREVIEW' AND "reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL)
);

-- Une seule version active par ville, audience et seuil de quantité à un instant donné.
-- Les seuils différents peuvent se recouvrir : le moteur retient le total le moins cher.
-- Le verrou parent sérialise les écritures concurrentes d'une même offre.
CREATE FUNCTION prevent_overlapping_offer_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM supplier_offers WHERE id = NEW."offerId" FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM supplier_offer_prices p
    WHERE p.id <> NEW.id AND p."offerId" = NEW."offerId" AND p."cityId" = NEW."cityId"
      AND p.audience = NEW.audience AND p.currency = NEW.currency AND p."minQuantity" = NEW."minQuantity"
      AND tstzrange(p."validFrom", p."validUntil", '[)') && tstzrange(NEW."validFrom", NEW."validUntil", '[)')
  ) THEN RAISE EXCEPTION 'Tarifs de même seuil et périodes incompatibles' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER offer_price_no_overlap BEFORE INSERT OR UPDATE ON supplier_offer_prices
FOR EACH ROW EXECUTE FUNCTION prevent_overlapping_offer_price();

CREATE FUNCTION protect_role_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE is_platform boolean;
BEGIN
  SELECT platform INTO is_platform FROM roles WHERE id = NEW."roleId" FOR SHARE;
  IF TG_TABLE_NAME = 'member_roles' AND is_platform THEN
    RAISE EXCEPTION 'Un rôle plateforme ne peut pas être attribué à un membre organisation';
  ELSIF TG_TABLE_NAME = 'platform_user_roles' AND NOT is_platform THEN
    RAISE EXCEPTION 'Un rôle organisation ne peut pas être attribué au niveau plateforme';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER member_role_scope BEFORE INSERT OR UPDATE ON member_roles FOR EACH ROW EXECUTE FUNCTION protect_role_scope();
CREATE TRIGGER platform_role_scope BEFORE INSERT OR UPDATE ON platform_user_roles FOR EACH ROW EXECUTE FUNCTION protect_role_scope();
CREATE FUNCTION protect_assigned_role_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.platform <> OLD.platform AND (
    EXISTS (SELECT 1 FROM member_roles WHERE "roleId" = NEW.id)
    OR EXISTS (SELECT 1 FROM platform_user_roles WHERE "roleId" = NEW.id)
  ) THEN RAISE EXCEPTION 'Le périmètre d’un rôle attribué est immuable'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER role_scope_immutable BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION protect_assigned_role_scope();

CREATE FUNCTION reject_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Historique immuable';
END;
$$;
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_history_mutation();
CREATE TRIGGER price_history_immutable BEFORE UPDATE OR DELETE ON price_history FOR EACH ROW EXECUTE FUNCTION reject_history_mutation();
