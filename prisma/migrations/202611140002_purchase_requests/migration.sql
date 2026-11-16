BEGIN;
-- CreateTable
CREATE TABLE "purchase_requests" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "idempotencyKey" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_request_versions" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "contentHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_request_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_request_items" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "productType" VARCHAR(24) NOT NULL,
    "categoryId" UUID,
    "variantId" UUID,
    "quantity" INTEGER NOT NULL,
    "unit" VARCHAR(60) NOT NULL,
    "packSize" INTEGER NOT NULL,
    "budget" DECIMAL(20,0),
    "neededBy" DATE,
    "notes" VARCHAR(2000) NOT NULL DEFAULT '',

    CONSTRAINT "purchase_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attribute_definitions" (
    "id" UUID NOT NULL,
    "productType" VARCHAR(24) NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "valueType" VARCHAR(12) NOT NULL,
    "unit" VARCHAR(30),
    "options" JSONB NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "product_attribute_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_item_requirements" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "definitionId" UUID NOT NULL,
    "operator" VARCHAR(12) NOT NULL,
    "importance" VARCHAR(12) NOT NULL,
    "value" VARCHAR(300) NOT NULL,

    CONSTRAINT "purchase_item_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verified_product_attributes" (
    "variantId" UUID NOT NULL,
    "definitionId" UUID NOT NULL,
    "value" VARCHAR(300) NOT NULL,
    "source" VARCHAR(500) NOT NULL,
    "verifiedAt" TIMESTAMPTZ(3) NOT NULL,
    "verifiedById" UUID NOT NULL,

    CONSTRAINT "verified_product_attributes_pkey" PRIMARY KEY ("variantId","definitionId")
);

-- CreateTable
CREATE TABLE "purchase_match_runs" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_match_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_matches" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "variantId" UUID,
    "status" VARCHAR(32) NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "product_matches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "purchase_requests_organizationId_updatedAt_idx" ON "purchase_requests"("organizationId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requests_organizationId_id_key" ON "purchase_requests"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requests_organizationId_authorId_idempotencyKey_key" ON "purchase_requests"("organizationId", "authorId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "purchase_request_versions_organizationId_requestId_idx" ON "purchase_request_versions"("organizationId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_request_versions_organizationId_id_key" ON "purchase_request_versions"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_request_versions_requestId_revision_key" ON "purchase_request_versions"("requestId", "revision");

-- CreateIndex
CREATE INDEX "purchase_request_items_organizationId_versionId_idx" ON "purchase_request_items"("organizationId", "versionId");

-- CreateIndex
CREATE INDEX "purchase_request_items_categoryId_idx" ON "purchase_request_items"("categoryId");

-- CreateIndex
CREATE INDEX "purchase_request_items_variantId_idx" ON "purchase_request_items"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_request_items_organizationId_versionId_id_key" ON "purchase_request_items"("organizationId", "versionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_request_items_versionId_clientId_key" ON "purchase_request_items"("versionId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_request_items_versionId_position_key" ON "purchase_request_items"("versionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "product_attribute_definitions_productType_key_key" ON "product_attribute_definitions"("productType", "key");

-- CreateIndex
CREATE INDEX "purchase_item_requirements_organizationId_versionId_itemId_idx" ON "purchase_item_requirements"("organizationId", "versionId", "itemId");

-- CreateIndex
CREATE INDEX "purchase_item_requirements_definitionId_idx" ON "purchase_item_requirements"("definitionId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_item_requirements_itemId_definitionId_key" ON "purchase_item_requirements"("itemId", "definitionId");

-- CreateIndex
CREATE INDEX "verified_product_attributes_definitionId_idx" ON "verified_product_attributes"("definitionId");

-- CreateIndex
CREATE INDEX "verified_product_attributes_verifiedById_idx" ON "verified_product_attributes"("verifiedById");

-- CreateIndex
CREATE INDEX "purchase_match_runs_organizationId_versionId_createdAt_idx" ON "purchase_match_runs"("organizationId", "versionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_match_runs_organizationId_versionId_id_key" ON "purchase_match_runs"("organizationId", "versionId", "id");

-- CreateIndex
CREATE INDEX "product_matches_organizationId_versionId_runId_idx" ON "product_matches"("organizationId", "versionId", "runId");

-- CreateIndex
CREATE INDEX "product_matches_organizationId_versionId_itemId_idx" ON "product_matches"("organizationId", "versionId", "itemId");

-- CreateIndex
CREATE INDEX "product_matches_variantId_idx" ON "product_matches"("variantId");

-- AddForeignKey
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_organizationId_authorId_fkey" FOREIGN KEY ("organizationId", "authorId") REFERENCES "organization_members"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_versions" ADD CONSTRAINT "purchase_request_versions_organizationId_requestId_fkey" FOREIGN KEY ("organizationId", "requestId") REFERENCES "purchase_requests"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_organizationId_versionId_fkey" FOREIGN KEY ("organizationId", "versionId") REFERENCES "purchase_request_versions"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_request_items" ADD CONSTRAINT "purchase_request_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_item_requirements" ADD CONSTRAINT "purchase_item_requirements_organizationId_versionId_itemId_fkey" FOREIGN KEY ("organizationId", "versionId", "itemId") REFERENCES "purchase_request_items"("organizationId", "versionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_item_requirements" ADD CONSTRAINT "purchase_item_requirements_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "product_attribute_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verified_product_attributes" ADD CONSTRAINT "verified_product_attributes_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verified_product_attributes" ADD CONSTRAINT "verified_product_attributes_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "product_attribute_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verified_product_attributes" ADD CONSTRAINT "verified_product_attributes_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_match_runs" ADD CONSTRAINT "purchase_match_runs_organizationId_versionId_fkey" FOREIGN KEY ("organizationId", "versionId") REFERENCES "purchase_request_versions"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_matches" ADD CONSTRAINT "product_matches_organizationId_versionId_runId_fkey" FOREIGN KEY ("organizationId", "versionId", "runId") REFERENCES "purchase_match_runs"("organizationId", "versionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_matches" ADD CONSTRAINT "product_matches_organizationId_versionId_itemId_fkey" FOREIGN KEY ("organizationId", "versionId", "itemId") REFERENCES "purchase_request_items"("organizationId", "versionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_matches" ADD CONSTRAINT "product_matches_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE purchase_requests ADD CONSTRAINT purchase_request_revision CHECK (revision>=0);
ALTER TABLE purchase_request_versions ADD CONSTRAINT request_version_revision CHECK (revision>=0);
ALTER TABLE purchase_request_items ADD CONSTRAINT request_item_quantity CHECK (quantity BETWEEN 1 AND 100000 AND "packSize" BETWEEN 1 AND 100000 AND position BETWEEN 0 AND 99 AND (budget IS NULL OR budget>=0));
ALTER TABLE purchase_request_items ADD CONSTRAINT request_item_type CHECK ("productType" IN ('COMPUTER','KEYBOARD','MOUSE','PRINTER','OFFICE_SUPPLY','OTHER'));
ALTER TABLE product_attribute_definitions ADD CONSTRAINT attribute_definition_type CHECK ("valueType" IN ('NUMBER','TEXT','CHOICE'));
ALTER TABLE purchase_item_requirements ADD CONSTRAINT requirement_kind CHECK (operator IN ('EQUAL','MIN','MAX') AND importance IN ('REQUIRED','PREFERRED'));
ALTER TABLE verified_product_attributes ADD CONSTRAINT evidence_source CHECK (length(trim(source))>0 AND length(trim(value))>0);
ALTER TABLE product_matches ADD CONSTRAINT match_status CHECK (status IN ('EXACT','EQUIVALENT_PROPOSE','INCOMPATIBLE','INFORMATION_MANQUANTE','NOT_FOUND'));
CREATE FUNCTION protect_purchase_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Version et résultats de besoins immuables'; END $$;
CREATE TRIGGER purchase_request_versions_immutable BEFORE UPDATE OR DELETE ON purchase_request_versions FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE TRIGGER purchase_request_items_immutable BEFORE UPDATE OR DELETE ON purchase_request_items FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE TRIGGER purchase_item_requirements_immutable BEFORE UPDATE OR DELETE ON purchase_item_requirements FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE TRIGGER purchase_match_runs_immutable BEFORE UPDATE OR DELETE ON purchase_match_runs FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE TRIGGER product_matches_immutable BEFORE UPDATE OR DELETE ON product_matches FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE TRIGGER product_attribute_definitions_immutable BEFORE UPDATE OR DELETE ON product_attribute_definitions FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot();
CREATE FUNCTION protect_purchase_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Liste conservée pour audit'; END IF;
 IF (to_jsonb(NEW)-ARRAY['title','revision','updatedAt']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['title','revision','updatedAt']) OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Révision invalide'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER purchase_request_protected BEFORE UPDATE OR DELETE ON purchase_requests FOR EACH ROW EXECUTE FUNCTION protect_purchase_request();
CREATE FUNCTION validate_purchase_current_version() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rid uuid; r purchase_requests%ROWTYPE; n integer;
BEGIN
 IF TG_TABLE_NAME='purchase_requests' THEN rid:=NEW.id; ELSE rid:=NEW."requestId"; END IF;
 SELECT * INTO r FROM purchase_requests WHERE id=rid;
 SELECT count(*) INTO n FROM purchase_request_versions WHERE "requestId"=rid;
 IF n<>r.revision+1 OR NOT EXISTS(SELECT 1 FROM purchase_request_versions WHERE "requestId"=rid AND revision=r.revision AND title=r.title) THEN RAISE EXCEPTION 'Version courante manquante ou incohérente'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER purchase_request_version_complete AFTER INSERT OR UPDATE ON purchase_requests DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_current_version();
CREATE CONSTRAINT TRIGGER purchase_version_complete AFTER INSERT ON purchase_request_versions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_current_version();
CREATE FUNCTION validate_requirement_definition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE product_type text; definition_type text; value_type text;
BEGIN
 SELECT "productType" INTO product_type FROM purchase_request_items WHERE id=NEW."itemId";
 SELECT "productType","valueType" INTO definition_type,value_type FROM product_attribute_definitions WHERE id=NEW."definitionId";
 IF product_type IS DISTINCT FROM definition_type OR (value_type<>'NUMBER' AND NEW.operator<>'EQUAL') THEN RAISE EXCEPTION 'Attribut incompatible'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER requirement_definition_check BEFORE INSERT ON purchase_item_requirements FOR EACH ROW EXECUTE FUNCTION validate_requirement_definition();
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000001','COMPUTER','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000002','COMPUTER','warranty','Garantie','NUMBER','mois','[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000003','COMPUTER','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000004','COMPUTER','ram','Mémoire RAM','NUMBER','Go','[]'::jsonb,3);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000005','COMPUTER','storage','Stockage','NUMBER','Go','[]'::jsonb,4);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000006','COMPUTER','processor','Processeur','TEXT',NULL,'[]'::jsonb,5);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000007','COMPUTER','usage','Usage professionnel','CHOICE',NULL,'["Bureautique","Développement","Graphisme"]'::jsonb,6);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000008','COMPUTER','connectivity','Connectivité','TEXT',NULL,'[]'::jsonb,7);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000009','KEYBOARD','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000010','KEYBOARD','warranty','Garantie','NUMBER','mois','[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000011','KEYBOARD','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000012','KEYBOARD','layout','Disposition','CHOICE',NULL,'["AZERTY","QWERTY"]'::jsonb,3);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000013','KEYBOARD','connectivity','Connectivité','TEXT',NULL,'[]'::jsonb,4);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000014','MOUSE','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000015','MOUSE','warranty','Garantie','NUMBER','mois','[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000016','MOUSE','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000017','MOUSE','connectivity','Connectivité','TEXT',NULL,'[]'::jsonb,3);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000018','MOUSE','buttons','Nombre de boutons','NUMBER','boutons','[]'::jsonb,4);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000019','PRINTER','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000020','PRINTER','warranty','Garantie','NUMBER','mois','[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000021','PRINTER','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000022','PRINTER','technology','Technologie','CHOICE',NULL,'["Laser","Jet d’encre","Thermique"]'::jsonb,3);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000023','PRINTER','color','Impression','CHOICE',NULL,'["Couleur","Monochrome"]'::jsonb,4);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000024','PRINTER','paper_size','Format de papier','TEXT',NULL,'[]'::jsonb,5);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000025','PRINTER','connectivity','Connectivité','TEXT',NULL,'[]'::jsonb,6);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000026','OFFICE_SUPPLY','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000027','OFFICE_SUPPLY','material','Matière','TEXT',NULL,'[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000028','OFFICE_SUPPLY','dimensions','Dimensions','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000029','OFFICE_SUPPLY','pieces','Contenu d’une boîte','NUMBER','pièces','[]'::jsonb,3);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000030','OFFICE_SUPPLY','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,4);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000031','OTHER','brand','Marque','TEXT',NULL,'[]'::jsonb,0);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000032','OTHER','warranty','Garantie','NUMBER','mois','[]'::jsonb,1);
INSERT INTO product_attribute_definitions (id,"productType",key,label,"valueType",unit,options,position) VALUES ('a7200000-0000-4000-8000-000000000033','OTHER','compatibility','Compatibilité','TEXT',NULL,'[]'::jsonb,2);
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'requests:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'requests:read-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'requests:write') ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'requests:write-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND r.platform=false AND p.key='requests:read-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND r.platform=false AND p.key='requests:write' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND r.platform=false AND p.key='requests:write-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND r.platform=false AND p.key='requests:read-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND r.platform=false AND p.key='requests:write' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND r.platform=false AND p.key='requests:write-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND r.platform=false AND p.key='requests:read-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND r.platform=false AND p.key='requests:write' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND r.platform=false AND p.key='requests:write-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND r.platform=false AND p.key='requests:read-all' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:requester' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:requester' AND r.platform=false AND p.key='requests:write' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND r.platform=false AND p.key='requests:read' ON CONFLICT DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND r.platform=false AND p.key='requests:read-all' ON CONFLICT DO NOTHING;
-- Un instantané ne peut recevoir de nouvelles lignes après sa transaction initiale.
ALTER TABLE purchase_request_versions ADD COLUMN "writeTransaction" bigint NOT NULL DEFAULT txid_current();
ALTER TABLE purchase_match_runs ADD COLUMN "writeTransaction" bigint NOT NULL DEFAULT txid_current();
CREATE FUNCTION protect_purchase_snapshot_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE transaction_id bigint;
BEGIN
 IF TG_TABLE_NAME='product_matches' THEN
  SELECT "writeTransaction" INTO transaction_id FROM purchase_match_runs WHERE id=NEW."runId";
 ELSE
  SELECT "writeTransaction" INTO transaction_id FROM purchase_request_versions WHERE id=NEW."versionId";
 END IF;
 IF transaction_id IS DISTINCT FROM txid_current() THEN RAISE EXCEPTION 'Instantané déjà clôturé'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER request_item_snapshot_insert BEFORE INSERT ON purchase_request_items FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot_insert();
CREATE TRIGGER request_requirement_snapshot_insert BEFORE INSERT ON purchase_item_requirements FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot_insert();
CREATE TRIGGER request_match_snapshot_insert BEFORE INSERT ON product_matches FOR EACH ROW EXECUTE FUNCTION protect_purchase_snapshot_insert();
COMMIT;
