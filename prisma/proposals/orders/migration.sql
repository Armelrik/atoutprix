-- PROPOSITION : hors prisma/migrations, jamais appliquée par db:deploy.
-- Commande agrégée, sous-commandes par fournisseur, snapshots et réservations.
CREATE TABLE purchase_orders (
 id uuid PRIMARY KEY,
 "userId" uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 "buyerOrganizationId" uuid REFERENCES organizations(id) ON DELETE RESTRICT,
 "cityId" uuid NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
 "zoneId" uuid NOT NULL,
 "idempotencyKey" varchar(120) NOT NULL,
 "seedTag" varchar(80),
 status varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','RESERVED','CANCELLED','EXPIRED')),
 currency char(3) NOT NULL DEFAULT 'XOF' CHECK(currency='XOF'),
 total numeric(20,0) NOT NULL CHECK(total>=0),
 "expiresAt" timestamptz NOT NULL,
 "createdAt" timestamptz NOT NULL DEFAULT now(),
 UNIQUE("userId","idempotencyKey"),
 FOREIGN KEY("zoneId","cityId") REFERENCES delivery_zones(id,"cityId") ON DELETE RESTRICT,
 CHECK("expiresAt">"createdAt")
);
CREATE INDEX purchase_orders_user_date ON purchase_orders("userId","createdAt");
CREATE INDEX purchase_orders_expiry ON purchase_orders(status,"expiresAt");
CREATE INDEX purchase_orders_seed ON purchase_orders("seedTag");
CREATE INDEX purchase_orders_buyer ON purchase_orders("buyerOrganizationId");
CREATE INDEX purchase_orders_city ON purchase_orders("cityId");
CREATE INDEX purchase_orders_zone ON purchase_orders("zoneId","cityId");
CREATE TABLE supplier_orders (
 id uuid PRIMARY KEY,
 "orderId" uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
 "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 total numeric(20,0) NOT NULL CHECK(total>=0),
 UNIQUE("orderId","organizationId")
);
CREATE INDEX supplier_orders_organization ON supplier_orders("organizationId");
CREATE TABLE purchase_order_lines (
 id uuid PRIMARY KEY,
 "supplierOrderId" uuid NOT NULL REFERENCES supplier_orders(id) ON DELETE RESTRICT,
 "offerId" uuid NOT NULL REFERENCES supplier_offers(id) ON DELETE RESTRICT,
 "productName" text NOT NULL CHECK(length(trim("productName"))>0),
 "variantLabel" text NOT NULL,
 unit text NOT NULL,
 "packSize" integer NOT NULL CHECK("packSize">0),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100000),
 "unitNet" numeric(20,6) NOT NULL CHECK("unitNet">=0),
 "taxRate" numeric(9,6) NOT NULL CHECK("taxRate" BETWEEN 0 AND 1),
 "deliveryFixedNet" numeric(20,6) NOT NULL CHECK("deliveryFixedNet">=0),
 "deliveryPerUnitNet" numeric(20,6) NOT NULL CHECK("deliveryPerUnitNet">=0),
 "deliveryTaxRate" numeric(9,6) NOT NULL CHECK("deliveryTaxRate" BETWEEN 0 AND 1),
 "merchandiseNet" numeric(20,0) NOT NULL CHECK("merchandiseNet"=round("unitNet"*quantity)),
 "merchandiseTax" numeric(20,0) NOT NULL CHECK("merchandiseTax"=round("merchandiseNet"*"taxRate")),
 "deliveryNet" numeric(20,0) NOT NULL CHECK("deliveryNet"=round("deliveryFixedNet"+"deliveryPerUnitNet"*quantity)),
 "deliveryTax" numeric(20,0) NOT NULL CHECK("deliveryTax"=round("deliveryNet"*"deliveryTaxRate")),
 total numeric(20,0) NOT NULL CHECK(total="merchandiseNet"+"merchandiseTax"+"deliveryNet"+"deliveryTax"),
 UNIQUE("supplierOrderId","offerId"), UNIQUE(id,"offerId")
);
CREATE INDEX purchase_order_lines_offer ON purchase_order_lines("offerId");
CREATE TABLE stock_reservations (
 id uuid PRIMARY KEY,
 "lineId" uuid NOT NULL UNIQUE,
 "offerId" uuid NOT NULL REFERENCES supplier_inventory("offerId") ON DELETE RESTRICT,
 quantity integer NOT NULL CHECK(quantity>0),
 status varchar(16) NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','RELEASED')),
 "expiresAt" timestamptz NOT NULL,
 "createdAt" timestamptz NOT NULL DEFAULT now(),
 UNIQUE("lineId","offerId"),
 FOREIGN KEY("lineId","offerId") REFERENCES purchase_order_lines(id,"offerId") ON DELETE RESTRICT,
 CHECK("expiresAt">"createdAt")
);
CREATE INDEX stock_reservations_offer ON stock_reservations("offerId",status);
CREATE INDEX stock_reservations_expiry ON stock_reservations(status,"expiresAt");

CREATE FUNCTION protect_order_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_status text; supplier_id uuid; actual_supplier uuid;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'Snapshot de commande immuable'; END IF;
 IF TG_TABLE_NAME='supplier_orders' THEN
  SELECT status INTO parent_status FROM purchase_orders WHERE id=NEW."orderId" FOR UPDATE;
 ELSE
  SELECT po.status,so."organizationId" INTO parent_status,supplier_id FROM supplier_orders so JOIN purchase_orders po ON po.id=so."orderId" WHERE so.id=NEW."supplierOrderId" FOR UPDATE OF po;
  SELECT "organizationId" INTO actual_supplier FROM supplier_offers WHERE id=NEW."offerId";
  IF actual_supplier IS DISTINCT FROM supplier_id THEN RAISE EXCEPTION 'Offre rattachée à un autre fournisseur'; END IF;
 END IF;
 IF parent_status IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Commande non éditable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_order_snapshot BEFORE INSERT OR UPDATE OR DELETE ON supplier_orders FOR EACH ROW EXECUTE FUNCTION protect_order_snapshot();
CREATE TRIGGER order_line_snapshot BEFORE INSERT OR UPDATE OR DELETE ON purchase_order_lines FOR EACH ROW EXECUTE FUNCTION protect_order_snapshot();

CREATE FUNCTION reserve_order_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected_quantity integer; deadline timestamptz; parent_status text;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Réservation immuable, utiliser RELEASED'; END IF;
 IF TG_OP='INSERT' THEN
  SELECT l.quantity,o."expiresAt",o.status INTO expected_quantity,deadline,parent_status FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" JOIN purchase_orders o ON o.id=so."orderId" WHERE l.id=NEW."lineId" FOR UPDATE OF o;
  IF NEW.quantity IS DISTINCT FROM expected_quantity OR NEW."expiresAt" IS DISTINCT FROM deadline OR parent_status<>'DRAFT' OR NEW.status<>'ACTIVE' OR deadline<=now() THEN RAISE EXCEPTION 'Réservation incohérente ou expirée'; END IF;
  UPDATE supplier_inventory SET reserved=reserved+NEW.quantity,"updatedAt"=now() WHERE "offerId"=NEW."offerId" AND "onHand"-reserved>=NEW.quantity;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock insuffisant'; END IF;
 ELSE
  IF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') OR (NEW.status<>OLD.status AND NOT(OLD.status='ACTIVE' AND NEW.status='RELEASED')) THEN RAISE EXCEPTION 'Modification de réservation interdite'; END IF;
  IF OLD.status='ACTIVE' AND NEW.status='RELEASED' THEN
   UPDATE supplier_inventory SET reserved=reserved-OLD.quantity,"updatedAt"=now() WHERE "offerId"=OLD."offerId" AND reserved>=OLD.quantity;
   IF NOT FOUND THEN RAISE EXCEPTION 'Stock réservé incohérent'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER order_stock BEFORE INSERT OR UPDATE OR DELETE ON stock_reservations FOR EACH ROW EXECUTE FUNCTION reserve_order_stock();

CREATE FUNCTION transition_purchase_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Commande conservée pour audit'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'DRAFT' THEN RAISE EXCEPTION 'Commande initialement DRAFT'; END IF;
 ELSIF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN RAISE EXCEPTION 'Commande immuable hors statut';
 ELSIF NEW.status<>OLD.status THEN
  IF NOT((OLD.status='DRAFT' AND NEW.status IN ('RESERVED','CANCELLED','EXPIRED')) OR (OLD.status='RESERVED' AND NEW.status IN ('CANCELLED','EXPIRED'))) THEN RAISE EXCEPTION 'Transition interdite'; END IF;
  IF NEW.status='RESERVED' AND NEW."expiresAt"<=now() THEN RAISE EXCEPTION 'Commande expirée'; END IF;
  IF NEW.status='EXPIRED' AND NEW."expiresAt">now() THEN RAISE EXCEPTION 'Échéance non atteinte'; END IF;
  IF NEW.status IN ('CANCELLED','EXPIRED') THEN
   UPDATE stock_reservations r SET status='RELEASED' FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" WHERE r."lineId"=l.id AND so."orderId"=NEW.id AND r.status='ACTIVE';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER order_state BEFORE INSERT OR UPDATE OR DELETE ON purchase_orders FOR EACH ROW EXECUTE FUNCTION transition_purchase_order();

-- Contrôles différés : création agrégée possible dans une seule transaction.
CREATE FUNCTION validate_purchase_order() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE order_id uuid; state text; grand_total numeric; n integer; sum_total numeric;
BEGIN
 IF TG_TABLE_NAME='purchase_orders' THEN order_id:=NEW.id;
 ELSIF TG_TABLE_NAME='supplier_orders' THEN order_id:=NEW."orderId";
 ELSIF TG_TABLE_NAME='purchase_order_lines' THEN SELECT "orderId" INTO order_id FROM supplier_orders WHERE id=NEW."supplierOrderId";
 ELSE SELECT so."orderId" INTO order_id FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" WHERE l.id=NEW."lineId"; END IF;
 SELECT status,total INTO state,grand_total FROM purchase_orders WHERE id=order_id;
 SELECT count(*),sum(total) INTO n,sum_total FROM supplier_orders WHERE "orderId"=order_id;
 IF n=0 OR sum_total IS DISTINCT FROM grand_total THEN RAISE EXCEPTION 'Total agrégé incohérent'; END IF;
 IF EXISTS(SELECT 1 FROM supplier_orders so WHERE so."orderId"=order_id AND (NOT EXISTS(SELECT 1 FROM purchase_order_lines l WHERE l."supplierOrderId"=so.id) OR so.total IS DISTINCT FROM (SELECT sum(l.total) FROM purchase_order_lines l WHERE l."supplierOrderId"=so.id))) THEN RAISE EXCEPTION 'Total fournisseur incohérent'; END IF;
 IF state='RESERVED' AND EXISTS(SELECT 1 FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" LEFT JOIN stock_reservations r ON r."lineId"=l.id AND r.status='ACTIVE' WHERE so."orderId"=order_id AND r.id IS NULL) THEN RAISE EXCEPTION 'Réservation manquante'; END IF;
 IF state IN ('CANCELLED','EXPIRED') AND EXISTS(SELECT 1 FROM stock_reservations r JOIN purchase_order_lines l ON l.id=r."lineId" JOIN supplier_orders so ON so.id=l."supplierOrderId" WHERE so."orderId"=order_id AND r.status='ACTIVE') THEN RAISE EXCEPTION 'Réservation non libérée'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER order_totals AFTER INSERT OR UPDATE ON purchase_orders DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_order();
CREATE CONSTRAINT TRIGGER supplier_totals AFTER INSERT ON supplier_orders DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_order();
CREATE CONSTRAINT TRIGGER line_totals AFTER INSERT ON purchase_order_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_order();
CREATE CONSTRAINT TRIGGER reservation_totals AFTER INSERT OR UPDATE ON stock_reservations DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_purchase_order();
