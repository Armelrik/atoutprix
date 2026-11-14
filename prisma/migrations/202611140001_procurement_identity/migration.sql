BEGIN;

-- AlterTable
ALTER TABLE "organization_members" ADD COLUMN     "approvalLimit" DECIMAL(20,0),
ADD COLUMN     "departmentId" UUID,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_permissions" (
    "memberId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "effect" VARCHAR(5) NOT NULL,

    CONSTRAINT "member_permissions_pkey" PRIMARY KEY ("memberId","permissionId")
);

-- CreateTable
CREATE TABLE "organization_invitations" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "roleKeys" JSONB NOT NULL,
    "createdById" UUID NOT NULL,
    "status" VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_policies" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "departmentId" UUID,
    "name" VARCHAR(120) NOT NULL,
    "minimum" DECIMAL(20,0) NOT NULL,
    "maximum" DECIMAL(20,0),
    "currency" CHAR(3) NOT NULL DEFAULT 'XOF',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_steps" (
    "id" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "approval_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requesterId" UUID NOT NULL,
    "departmentId" UUID,
    "policyId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "amount" DECIMAL(20,0) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'XOF',
    "status" VARCHAR(20) NOT NULL DEFAULT 'IN_REVIEW',
    "currentStep" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "idempotencyKey" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_decisions" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "step" INTEGER NOT NULL,
    "decision" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "departments_organizationId_id_key" ON "departments"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_organizationId_name_key" ON "departments"("organizationId", "name");

-- CreateIndex
CREATE INDEX "member_permissions_permissionId_idx" ON "member_permissions"("permissionId");

-- CreateIndex
CREATE INDEX "organization_invitations_organizationId_status_idx" ON "organization_invitations"("organizationId", "status");

-- CreateIndex
CREATE INDEX "organization_invitations_email_status_idx" ON "organization_invitations"("email", "status");

-- CreateIndex
CREATE INDEX "approval_policies_organizationId_active_idx" ON "approval_policies"("organizationId", "active");

-- CreateIndex
CREATE INDEX "approval_policies_organizationId_departmentId_idx" ON "approval_policies"("organizationId", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_policies_organizationId_id_key" ON "approval_policies"("organizationId", "id");

-- CreateIndex
CREATE INDEX "approval_steps_roleId_idx" ON "approval_steps"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_policyId_position_key" ON "approval_steps"("policyId", "position");

-- CreateIndex
CREATE INDEX "approval_requests_organizationId_status_createdAt_idx" ON "approval_requests"("organizationId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "approval_requests_organizationId_departmentId_idx" ON "approval_requests"("organizationId", "departmentId");

-- CreateIndex
CREATE INDEX "approval_requests_organizationId_policyId_idx" ON "approval_requests"("organizationId", "policyId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_requests_organizationId_id_key" ON "approval_requests"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_requests_organizationId_requesterId_idempotencyKey_key" ON "approval_requests"("organizationId", "requesterId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "approval_decisions_organizationId_memberId_idx" ON "approval_decisions"("organizationId", "memberId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_decisions_requestId_step_key" ON "approval_decisions"("requestId", "step");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_organizationId_id_key" ON "organization_members"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organizationId_departmentId_fkey" FOREIGN KEY ("organizationId", "departmentId") REFERENCES "departments"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policies" ADD CONSTRAINT "approval_policies_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policies" ADD CONSTRAINT "approval_policies_organizationId_departmentId_fkey" FOREIGN KEY ("organizationId", "departmentId") REFERENCES "departments"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "approval_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_organizationId_requesterId_fkey" FOREIGN KEY ("organizationId", "requesterId") REFERENCES "organization_members"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_organizationId_departmentId_fkey" FOREIGN KEY ("organizationId", "departmentId") REFERENCES "departments"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_organizationId_policyId_fkey" FOREIGN KEY ("organizationId", "policyId") REFERENCES "approval_policies"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_organizationId_requestId_fkey" FOREIGN KEY ("organizationId", "requestId") REFERENCES "approval_requests"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_organizationId_memberId_fkey" FOREIGN KEY ("organizationId", "memberId") REFERENCES "organization_members"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Contraintes métier complémentaires, sans modification des données existantes.
ALTER TABLE organization_members ADD CONSTRAINT member_procurement_limits CHECK (revision >= 0 AND ("approvalLimit" IS NULL OR "approvalLimit" >= 0));
ALTER TABLE member_permissions ADD CONSTRAINT member_permission_effect CHECK (effect IN ('ALLOW','DENY'));
ALTER TABLE organization_invitations ADD CONSTRAINT invitation_status CHECK (status IN ('PENDING','ACCEPTED','REVOKED'));
ALTER TABLE approval_policies ADD CONSTRAINT policy_amounts CHECK (minimum >= 0 AND (maximum IS NULL OR maximum >= minimum) AND currency='XOF');
ALTER TABLE approval_steps ADD CONSTRAINT approval_step_positive CHECK (position > 0);
ALTER TABLE approval_requests ADD CONSTRAINT approval_request_state CHECK (amount >= 0 AND currency='XOF' AND revision >= 0 AND "currentStep" > 0 AND status IN ('IN_REVIEW','APPROVED','REJECTED','CHANGES_REQUESTED'));
ALTER TABLE approval_decisions ADD CONSTRAINT approval_decision_state CHECK (step > 0 AND decision IN ('APPROVED','REJECTED','CHANGES_REQUESTED') AND length(trim(reason)) >= 5);

CREATE FUNCTION protect_approval_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Politique conservée'; END IF;
 IF (to_jsonb(NEW)-'active') IS DISTINCT FROM (to_jsonb(OLD)-'active') OR (NOT OLD.active AND NEW.active) THEN RAISE EXCEPTION 'Créer une nouvelle version de politique'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER approval_policy_immutable BEFORE UPDATE OR DELETE ON approval_policies FOR EACH ROW EXECUTE FUNCTION protect_approval_policy();
CREATE FUNCTION protect_approval_step() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Étape immuable'; END IF;
 IF EXISTS(SELECT 1 FROM approval_requests WHERE "policyId"=NEW."policyId") THEN RAISE EXCEPTION 'Politique déjà utilisée'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER approval_step_immutable BEFORE INSERT OR UPDATE OR DELETE ON approval_steps FOR EACH ROW EXECUTE FUNCTION protect_approval_step();
CREATE FUNCTION protect_approval_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Décision conservée pour audit'; END $$;
CREATE TRIGGER approval_decision_immutable BEFORE UPDATE OR DELETE ON approval_decisions FOR EACH ROW EXECUTE FUNCTION protect_approval_decision();
CREATE FUNCTION protect_approval_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Demande conservée pour audit'; END IF;
 IF OLD.status<>'IN_REVIEW' OR (to_jsonb(NEW)-ARRAY['status','revision','currentStep']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','revision','currentStep']) OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Demande figée ou révision invalide'; END IF;
 IF (NEW.status='IN_REVIEW' AND NEW."currentStep"<>OLD."currentStep"+1) OR (NEW.status<>'IN_REVIEW' AND NEW."currentStep"<>OLD."currentStep") THEN RAISE EXCEPTION 'Étape invalide'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER approval_request_immutable BEFORE UPDATE OR DELETE ON approval_requests FOR EACH ROW EXECUTE FUNCTION protect_approval_request();

-- En cas de collision avec des rôles créés hors migration, examiner les droits
-- avant de poursuivre : ne jamais élargir implicitement un rôle déjà attribué.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM roles WHERE key IN ('buyer:admin','buyer:manager','buyer:operational','buyer:finance','buyer:requester','buyer:auditor','supplier:admin','supplier:catalog','supplier:sales','supplier:logistics','platform:superadmin','platform:country-manager','platform:commercial','platform:support','platform:finance')) THEN
  RAISE EXCEPTION 'Rôles Procurement préexistants : rapprochement manuel requis avant migration';
 END IF;
END $$;
-- Référentiel uniquement : aucun rôle attribué à un utilisateur existant.
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:admin',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='members:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='members:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'departments:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='departments:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'policies:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='policies:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='approvals:read-all' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:submit') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='approvals:submit' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'audit:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='audit:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'comparison:professional') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:admin' AND p.key='comparison:professional' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:manager',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='members:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='approvals:read-all' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:submit') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='approvals:submit' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:decide') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='approvals:decide' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'comparison:professional') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:manager' AND p.key='comparison:professional' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:operational',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:submit') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND p.key='approvals:submit' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'comparison:professional') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:operational' AND p.key='comparison:professional' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:finance',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND p.key='members:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND p.key='approvals:read-all' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:decide') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND p.key='approvals:decide' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'audit:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:finance' AND p.key='audit:read' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:requester',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:requester' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:submit') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:requester' AND p.key='approvals:submit' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'buyer:auditor',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND p.key='members:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND p.key='approvals:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'approvals:read-all') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND p.key='approvals:read-all' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'audit:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='buyer:auditor' AND p.key='audit:read' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'supplier:admin',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'members:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:admin' AND p.key='members:read' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:members:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:admin' AND p.key='supplier:members:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:catalog:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:admin' AND p.key='supplier:catalog:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:quotes:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:admin' AND p.key='supplier:quotes:manage' ON CONFLICT DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:logistics:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:admin' AND p.key='supplier:logistics:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'supplier:catalog',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:catalog:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:catalog' AND p.key='supplier:catalog:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'supplier:sales',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:quotes:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:sales' AND p.key='supplier:quotes:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'supplier:logistics',false) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'supplier:logistics:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='supplier:logistics' AND p.key='supplier:logistics:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'platform:superadmin',true) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'organizations:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='platform:superadmin' AND p.key='organizations:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'platform:country-manager',true) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'organizations:manage-country') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='platform:country-manager' AND p.key='organizations:manage-country' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'platform:commercial',true) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'organizations:manage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='platform:commercial' AND p.key='organizations:manage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'platform:support',true) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'support:triage') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='platform:support' AND p.key='support:triage' ON CONFLICT DO NOTHING;
INSERT INTO roles (id,key,platform) VALUES (gen_random_uuid(),'platform:finance',true) ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (id,key) VALUES (gen_random_uuid(),'finance:read') ON CONFLICT (key) DO NOTHING;
INSERT INTO role_permissions ("roleId","permissionId") SELECT r.id,p.id FROM roles r,permissions p WHERE r.key='platform:finance' AND p.key='finance:read' ON CONFLICT DO NOTHING;

CREATE TABLE platform_country_grants (
 "userId" uuid NOT NULL, "roleId" uuid NOT NULL, "countryCode" char(2) NOT NULL CHECK ("countryCode" ~ '^[A-Z]{2}$'),
 PRIMARY KEY ("userId","roleId","countryCode"),
 FOREIGN KEY ("userId","roleId") REFERENCES platform_user_roles("userId","roleId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE FUNCTION protect_procurement_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.action LIKE 'procurement.%' THEN RAISE EXCEPTION 'Audit procurement immuable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER procurement_audit_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION protect_procurement_audit();

CREATE FUNCTION validate_approval_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE request_id uuid; r approval_requests%ROWTYPE; n integer; last_step integer; total_steps integer; last_decision text;
BEGIN
 IF TG_TABLE_NAME='approval_requests' THEN request_id:=NEW.id; ELSE request_id:=NEW."requestId"; END IF;
 SELECT * INTO r FROM approval_requests WHERE id=request_id;
 SELECT count(*),max(step) INTO n,last_step FROM approval_decisions WHERE "requestId"=request_id;
 SELECT count(*) INTO total_steps FROM approval_steps WHERE "policyId"=r."policyId";
 IF total_steps=0 OR r.revision<>n OR (n>0 AND last_step<>n) THEN RAISE EXCEPTION 'Historique incomplet'; END IF;
 IF EXISTS(SELECT 1 FROM approval_decisions d WHERE d."requestId"=request_id AND (d."memberId"=r."requesterId" OR (d.step<n AND d.decision<>'APPROVED'))) THEN RAISE EXCEPTION 'Décision incohérente'; END IF;
 IF EXISTS(SELECT 1 FROM approval_decisions WHERE "requestId"=request_id GROUP BY "memberId" HAVING count(*)>1) THEN RAISE EXCEPTION 'Approbateur distinct requis'; END IF;
 SELECT decision INTO last_decision FROM approval_decisions WHERE "requestId"=request_id ORDER BY step DESC LIMIT 1;
 IF r.status='IN_REVIEW' THEN
  IF r."currentStep"<>n+1 OR n>=total_steps OR (n>0 AND last_decision<>'APPROVED') THEN RAISE EXCEPTION 'Étape courante incohérente'; END IF;
 ELSE
  IF n=0 OR r."currentStep"<>n OR last_decision<>r.status OR (r.status='APPROVED' AND n<>total_steps) THEN RAISE EXCEPTION 'Décision finale incohérente'; END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER approval_request_history AFTER INSERT OR UPDATE ON approval_requests DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_approval_history();
CREATE CONSTRAINT TRIGGER approval_decision_history AFTER INSERT ON approval_decisions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_approval_history();

COMMIT;
