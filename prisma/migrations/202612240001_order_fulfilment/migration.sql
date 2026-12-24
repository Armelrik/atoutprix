-- Suivi des commandes : confirmation par un opérateur, livraison, coordonnées
-- et journal. Aucune donnée existante n'est modifiée ni supprimée.
ALTER TABLE purchase_orders DROP CONSTRAINT purchase_orders_status_check;
ALTER TABLE purchase_orders ADD CONSTRAINT purchase_orders_status_check CHECK(status IN ('DRAFT','RESERVED','CONFIRMED','DELIVERED','CANCELLED','EXPIRED'));
ALTER TABLE stock_reservations DROP CONSTRAINT stock_reservations_status_check;
ALTER TABLE stock_reservations ADD CONSTRAINT stock_reservations_status_check CHECK(status IN ('ACTIVE','RELEASED','CONSUMED'));

-- Coordonnées séparées de la commande, immuable : elles pourront être purgées.
CREATE TABLE purchase_order_contacts (
 "orderId" uuid PRIMARY KEY REFERENCES purchase_orders(id) ON DELETE RESTRICT,
 name varchar(100) NOT NULL CHECK(length(trim(name))>1),
 phone varchar(24) NOT NULL CHECK(length(trim(phone))>7),
 address varchar(300) NOT NULL CHECK(length(trim(address))>3),
 note varchar(500)
);
CREATE TABLE purchase_order_events (
 id uuid PRIMARY KEY,
 "orderId" uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
 status varchar(16) NOT NULL,
 "actorId" uuid REFERENCES users(id) ON DELETE SET NULL,
 note varchar(500),
 "createdAt" timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX purchase_order_events_order ON purchase_order_events("orderId","createdAt");

CREATE OR REPLACE FUNCTION reserve_order_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE expected_quantity integer; deadline timestamptz; parent_status text;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Réservation immuable, utiliser RELEASED'; END IF;
 IF TG_OP='INSERT' THEN
  SELECT l.quantity,o."expiresAt",o.status INTO expected_quantity,deadline,parent_status FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" JOIN purchase_orders o ON o.id=so."orderId" WHERE l.id=NEW."lineId" FOR UPDATE OF o;
  IF NEW.quantity IS DISTINCT FROM expected_quantity OR NEW."expiresAt" IS DISTINCT FROM deadline OR parent_status<>'DRAFT' OR NEW.status<>'ACTIVE' OR deadline<=now() THEN RAISE EXCEPTION 'Réservation incohérente ou expirée'; END IF;
  UPDATE supplier_inventory SET reserved=reserved+NEW.quantity,"updatedAt"=now() WHERE "offerId"=NEW."offerId" AND "onHand"-reserved>=NEW.quantity;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock insuffisant'; END IF;
 ELSE
  IF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') OR (NEW.status<>OLD.status AND NOT(OLD.status='ACTIVE' AND NEW.status IN ('RELEASED','CONSUMED'))) THEN RAISE EXCEPTION 'Modification de réservation interdite'; END IF;
  IF OLD.status='ACTIVE' AND NEW.status<>'ACTIVE' THEN
   -- Livré : la marchandise quitte le stock. Annulé ou expiré : elle redevient disponible.
   UPDATE supplier_inventory SET reserved=reserved-OLD.quantity,"onHand"="onHand"-CASE WHEN NEW.status='CONSUMED' THEN OLD.quantity ELSE 0 END,"updatedAt"=now() WHERE "offerId"=OLD."offerId" AND reserved>=OLD.quantity AND "onHand">=OLD.quantity;
   IF NOT FOUND THEN RAISE EXCEPTION 'Stock réservé incohérent'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION transition_purchase_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Commande conservée pour audit'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'DRAFT' THEN RAISE EXCEPTION 'Commande initialement DRAFT'; END IF;
 ELSIF (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN RAISE EXCEPTION 'Commande immuable hors statut';
 ELSIF NEW.status<>OLD.status THEN
  IF NOT((OLD.status='DRAFT' AND NEW.status IN ('RESERVED','CANCELLED','EXPIRED')) OR (OLD.status='RESERVED' AND NEW.status IN ('CONFIRMED','CANCELLED','EXPIRED')) OR (OLD.status='CONFIRMED' AND NEW.status IN ('DELIVERED','CANCELLED'))) THEN RAISE EXCEPTION 'Transition interdite'; END IF;
  IF NEW.status IN ('RESERVED','CONFIRMED') AND NEW."expiresAt"<=now() THEN RAISE EXCEPTION 'Commande expirée'; END IF;
  IF NEW.status='EXPIRED' AND NEW."expiresAt">now() THEN RAISE EXCEPTION 'Échéance non atteinte'; END IF;
  IF NEW.status IN ('CANCELLED','EXPIRED','DELIVERED') THEN
   UPDATE stock_reservations r SET status=CASE WHEN NEW.status='DELIVERED' THEN 'CONSUMED' ELSE 'RELEASED' END FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" WHERE r."lineId"=l.id AND so."orderId"=NEW.id AND r.status='ACTIVE';
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION validate_purchase_order() RETURNS trigger LANGUAGE plpgsql AS $$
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
 IF state IN ('RESERVED','CONFIRMED') AND EXISTS(SELECT 1 FROM purchase_order_lines l JOIN supplier_orders so ON so.id=l."supplierOrderId" LEFT JOIN stock_reservations r ON r."lineId"=l.id AND r.status='ACTIVE' WHERE so."orderId"=order_id AND r.id IS NULL) THEN RAISE EXCEPTION 'Réservation manquante'; END IF;
 IF state IN ('CANCELLED','EXPIRED','DELIVERED') AND EXISTS(SELECT 1 FROM stock_reservations r JOIN purchase_order_lines l ON l.id=r."lineId" JOIN supplier_orders so ON so.id=l."supplierOrderId" WHERE so."orderId"=order_id AND r.status='ACTIVE') THEN RAISE EXCEPTION 'Réservation non libérée'; END IF;
 RETURN NULL;
END $$;

CREATE FUNCTION protect_order_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 -- Seule l'anonymisation de l'auteur (suppression du compte) est admise.
 IF TG_OP='UPDATE' AND NEW."actorId" IS NULL AND (to_jsonb(NEW)-'actorId') IS NOT DISTINCT FROM (to_jsonb(OLD)-'actorId') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Journal de commande immuable';
END $$;
CREATE TRIGGER order_event_immutable BEFORE UPDATE OR DELETE ON purchase_order_events FOR EACH ROW EXECUTE FUNCTION protect_order_event();
