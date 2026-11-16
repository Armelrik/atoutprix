-- Phase 3 : pièces privées, devis externes, dossiers de comparaison figés.
-- Toutes les relations privées portent l'organisation (clés composites).

CREATE TABLE quote_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" uuid NOT NULL,
  "requestId" uuid NOT NULL,
  "uploadedById" uuid NOT NULL,
  "fileName" varchar(200) NOT NULL,
  "contentType" varchar(100) NOT NULL,
  size integer NOT NULL CHECK (size > 0 AND size <= 10485760),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  "storageKey" varchar(300) NOT NULL UNIQUE,
  kind varchar(10) NOT NULL CHECK (kind IN ('PDF','XLSX','XLS','CSV')),
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT quote_documents_org_id UNIQUE ("organizationId", id),
  CONSTRAINT quote_documents_request_sha UNIQUE ("requestId", sha256),
  FOREIGN KEY ("organizationId", "requestId") REFERENCES purchase_requests("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "uploadedById") REFERENCES organization_members("organizationId", id) ON DELETE RESTRICT
);
CREATE INDEX quote_documents_org_request ON quote_documents ("organizationId", "requestId");

CREATE TABLE external_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" uuid NOT NULL,
  "requestId" uuid NOT NULL,
  "createdById" uuid NOT NULL,
  "documentId" uuid,
  "supplierName" varchar(160) NOT NULL CHECK (length(trim("supplierName")) > 0),
  reference varchar(80) NOT NULL DEFAULT '',
  "issuedAt" date NOT NULL,
  "validUntil" date CHECK ("validUntil" IS NULL OR "validUntil" >= "issuedAt"),
  currency char(3) NOT NULL DEFAULT 'XOF' CHECK (currency ~ '^[A-Z]{3}$'),
  "deliveryNet" numeric(20,6) CHECK ("deliveryNet" IS NULL OR "deliveryNet" >= 0),
  "deliveryTaxRate" numeric(9,6) CHECK ("deliveryTaxRate" IS NULL OR ("deliveryTaxRate" >= 0 AND "deliveryTaxRate" <= 1)),
  "warrantyMonths" integer CHECK ("warrantyMonths" IS NULL OR "warrantyMonths" BETWEEN 0 AND 240),
  "leadDays" integer CHECK ("leadDays" IS NULL OR "leadDays" BETWEEN 0 AND 730),
  conditions varchar(2000) NOT NULL DEFAULT '',
  source varchar(10) NOT NULL CHECK (source IN ('MANUAL','CSV')),
  revision integer NOT NULL DEFAULT 0,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now(),
  "deletedAt" timestamptz(3),
  CONSTRAINT external_quotes_org_id UNIQUE ("organizationId", id),
  FOREIGN KEY ("organizationId", "requestId") REFERENCES purchase_requests("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "createdById") REFERENCES organization_members("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "documentId") REFERENCES quote_documents("organizationId", id) ON DELETE RESTRICT
);
CREATE INDEX external_quotes_org_request ON external_quotes ("organizationId", "requestId", "deletedAt");

CREATE TABLE external_quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" uuid NOT NULL,
  "quoteId" uuid NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  label varchar(200) NOT NULL CHECK (length(trim(label)) > 0),
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 1000000),
  unit varchar(60) NOT NULL CHECK (length(trim(unit)) > 0),
  "packSize" integer NOT NULL DEFAULT 1 CHECK ("packSize" > 0 AND "packSize" <= 100000),
  "unitNet" numeric(20,6) CHECK ("unitNet" IS NULL OR "unitNet" >= 0),
  "taxRate" numeric(9,6) CHECK ("taxRate" IS NULL OR ("taxRate" >= 0 AND "taxRate" <= 1)),
  -- Identifiant client stable d'une ligne de besoin (purchase_request_items."clientId"),
  -- conservé d'une version de la liste à l'autre. Une ligne de devis couvre au plus un besoin.
  "needClientId" uuid,
  CONSTRAINT external_quote_items_position UNIQUE ("quoteId", position),
  FOREIGN KEY ("organizationId", "quoteId") REFERENCES external_quotes("organizationId", id) ON DELETE RESTRICT
);
CREATE INDEX external_quote_items_org_quote ON external_quote_items ("organizationId", "quoteId");

CREATE TABLE quote_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" uuid NOT NULL,
  "requestId" uuid NOT NULL,
  "versionId" uuid NOT NULL,
  number integer NOT NULL CHECK (number > 0),
  "createdById" uuid NOT NULL,
  "rulesVersion" varchar(30) NOT NULL,
  snapshot jsonb NOT NULL,
  "contentHash" char(64) NOT NULL,
  "selectedQuoteId" uuid,
  "selectedTotal" numeric(20,0),
  currency char(3) NOT NULL DEFAULT 'XOF',
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "validatedById" uuid,
  "validatedAt" timestamptz(3),
  "validationNote" varchar(1000),
  CONSTRAINT quote_comparisons_org_id UNIQUE ("organizationId", id),
  CONSTRAINT quote_comparisons_number UNIQUE ("requestId", number),
  CONSTRAINT quote_comparisons_validation CHECK (("validatedById" IS NULL) = ("validatedAt" IS NULL)),
  CONSTRAINT quote_comparisons_selection CHECK (("selectedQuoteId" IS NULL) = ("selectedTotal" IS NULL)),
  FOREIGN KEY ("organizationId", "requestId") REFERENCES purchase_requests("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "versionId") REFERENCES purchase_request_versions("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "createdById") REFERENCES organization_members("organizationId", id) ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "validatedById") REFERENCES organization_members("organizationId", id) ON DELETE RESTRICT
);
CREATE INDEX quote_comparisons_org_request ON quote_comparisons ("organizationId", "requestId", "createdAt");

-- Un dossier figé ne se modifie pas : seule la validation (une fois) est permise.
CREATE FUNCTION protect_quote_comparison() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Dossier de comparaison figé : suppression interdite';
  END IF;
  IF OLD."validatedAt" IS NOT NULL
     OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
     OR NEW."contentHash" IS DISTINCT FROM OLD."contentHash"
     OR NEW."selectedQuoteId" IS DISTINCT FROM OLD."selectedQuoteId"
     OR NEW."selectedTotal" IS DISTINCT FROM OLD."selectedTotal"
     OR NEW."versionId" IS DISTINCT FROM OLD."versionId"
     OR NEW."requestId" IS DISTINCT FROM OLD."requestId"
     OR NEW."organizationId" IS DISTINCT FROM OLD."organizationId"
     OR NEW.number IS DISTINCT FROM OLD.number
     OR NEW."rulesVersion" IS DISTINCT FROM OLD."rulesVersion"
     OR NEW."createdById" IS DISTINCT FROM OLD."createdById"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt"
     OR NEW.currency IS DISTINCT FROM OLD.currency THEN
    RAISE EXCEPTION 'Dossier de comparaison figé : modification interdite';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER quote_comparison_immutable BEFORE UPDATE OR DELETE ON quote_comparisons
  FOR EACH ROW EXECUTE FUNCTION protect_quote_comparison();

ALTER TABLE quote_documents ADD CONSTRAINT quote_documents_organization FOREIGN KEY ("organizationId") REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE external_quotes ADD CONSTRAINT external_quotes_organization FOREIGN KEY ("organizationId") REFERENCES organizations(id) ON DELETE RESTRICT;
ALTER TABLE quote_comparisons ADD CONSTRAINT quote_comparisons_organization FOREIGN KEY ("organizationId") REFERENCES organizations(id) ON DELETE RESTRICT;

-- Demande d'approbation adossée à un dossier versionné (facultatif, phase 1 compatible).
ALTER TABLE approval_requests ADD COLUMN "comparisonId" uuid;
ALTER TABLE approval_requests ADD CONSTRAINT approval_requests_comparison
  FOREIGN KEY ("organizationId", "comparisonId") REFERENCES quote_comparisons("organizationId", id) ON DELETE RESTRICT;
CREATE INDEX approval_requests_comparison ON approval_requests ("organizationId", "comparisonId");

-- Permissions organisationnelles de la phase 3.
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'quotes:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'quotes:write') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'quotes:validate') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'quotes:export') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId")
SELECT r.id, p.id FROM roles r JOIN permissions p ON (r.key, p.key) IN (
  ('buyer:admin','quotes:read'),('buyer:admin','quotes:write'),('buyer:admin','quotes:validate'),('buyer:admin','quotes:export'),
  ('buyer:manager','quotes:read'),('buyer:manager','quotes:write'),('buyer:manager','quotes:validate'),('buyer:manager','quotes:export'),
  ('buyer:operational','quotes:read'),('buyer:operational','quotes:write'),
  ('buyer:finance','quotes:read'),('buyer:finance','quotes:validate'),('buyer:finance','quotes:export'),
  ('buyer:auditor','quotes:read'),('buyer:auditor','quotes:export')
) WHERE r.platform = false
ON CONFLICT DO NOTHING;
