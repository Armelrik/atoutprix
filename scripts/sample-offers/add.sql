-- Offres d'exemple sur les produits publiés : prix, stocks et délais FICTIFS.
-- Le préfixe « DÉMO » du fournisseur les signale au comparateur, qui les
-- étiquette, interdit leur réservation et les masque dès qu'une offre réelle
-- existe. Rejouable : les exemples précédents sont d'abord retirés (remove.sql).
-- Identifiants stables, au format UUID v4 exigé par le site.
INSERT INTO organizations (id,"legalName","countryCode")
SELECT overlay(overlay(md5('exemple:'||nom) placing '4' from 13) placing '8' from 17)::uuid,'DÉMO Exemple — '||nom,'ML' FROM unnest(ARRAY['Prix bas','Équilibre','Express','Volume']) nom;

INSERT INTO supplier_profiles ("organizationId",status,"approvedAt")
SELECT id,'APPROVED',now() FROM organizations WHERE "legalName" LIKE 'DÉMO Exemple — %';

-- « Volume » ne couvre que deux produits sur trois, pour varier les résultats.
INSERT INTO supplier_offers (id,"publicToken","organizationId","variantId","supplierSku",active,accessories)
SELECT overlay(overlay(md5(o.id::text||v.id::text) placing '4' from 13) placing '8' from 17)::uuid,gen_random_uuid(),o.id,v.id,'EXEMPLE-'||v.id,true,
 CASE
  WHEN o."legalName" LIKE '%Prix bas' THEN '{}'
  WHEN v.sku LIKE 'REC-%' AND p.name !~* '^(ordinateur|tablette)' THEN '{}'
  WHEN p.name ~* 'tablette|ipad' THEN CASE WHEN o."legalName" LIKE '%Express' THEN '{Sacoche,Stylet}' ELSE '{Chargeur}' END
  WHEN p.name ~* 'bureau|serveur|prodesk' THEN CASE WHEN o."legalName" LIKE '%Express' THEN '{Souris,Clavier}' ELSE '{Câbles}' END
  WHEN o."legalName" LIKE '%Express' THEN '{Sacoche,Souris}'
  WHEN o."legalName" LIKE '%Volume' THEN '{Chargeur}'
  ELSE '{Sacoche}'
 END::text[]
FROM organizations o CROSS JOIN product_variants v JOIN products p ON p.id=v."productId"
WHERE o."legalName" LIKE 'DÉMO Exemple — %' AND v.active AND p.active AND p."deletedAt" IS NULL AND p.name NOT LIKE 'DÉMO%'
 AND (o."legalName" NOT LIKE '%Volume' OR get_byte(decode(md5(v.id::text),'hex'),0)%3<>0);

INSERT INTO supplier_inventory ("offerId","onHand",reserved,"updatedAt")
SELECT o.id,10+get_byte(decode(md5(o.id::text),'hex'),1)%50,0,now()
FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" WHERE g."legalName" LIKE 'DÉMO Exemple — %';

-- Ordre de grandeur : moyenne INSTAT 2021 (TTC) du produit ; pour les produits
-- récents, un prix INVENTÉ ci-dessous ; à défaut 350 000 F CFA. Puis un coefficient par fournisseur et un écart de ± 4 % par offre.
INSERT INTO supplier_offer_prices (id,"offerId","cityId",audience,currency,"minQuantity","unitNet","taxRate","validFrom")
SELECT gen_random_uuid(),b.id,c.id,t.audience::"PriceAudience",'XOF',t.seuil,greatest(round(b.base*t.coef/100)*100,100),0.18,now()
FROM (
 SELECT o.id,g."legalName" nom,
  coalesce((SELECT avg(r.mean) FROM source_catalog_entries e JOIN reference_price_observations r ON r."entryId"=e.id WHERE e."variantId"=o."variantId" AND r.mean>0),f.ttc,350000)/1.18
  *(0.96+get_byte(decode(md5(o.id::text),'hex'),2)/255.0*0.08)
  *CASE WHEN g."legalName" LIKE '%Prix bas' THEN 0.93 WHEN g."legalName" LIKE '%Express' THEN 1.09 WHEN g."legalName" LIKE '%Volume' THEN 1.03 ELSE 1 END base
 FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" JOIN product_variants v ON v.id=o."variantId"
 LEFT JOIN (VALUES
  ('REC-HP-250-G10',390000),('REC-LENOVO-V15-G4',400000),('REC-LENOVO-E14-G6',690000),('REC-ASUS-X1504VA',420000),
  ('REC-APPLE-MBA13-M4',850000),('REC-HP-290-G9',430000),('REC-DELL-7020-SFF',620000),('REC-SAMSUNG-TAB-A9P',160000),
  ('REC-APPLE-IPAD-A16',310000),('REC-SAMSUNG-A16',105000),('REC-TECNO-SPARK-30C',80000),('REC-XIAOMI-RN14',135000),
  ('REC-DELL-P2425H',120000),('REC-EPSON-CO-W01',310000),('REC-HP-M111W',95000),('REC-HP-4103FDN',290000),
  ('REC-CANON-LBP646CDW',260000),('REC-EPSON-L3250',150000),('REC-HP-W1500A',42000),('REC-EPSON-103-NOIR',8000),
  ('REC-SAMSUNG-T7-1T',85000),('REC-SEAGATE-EXP-2T',60000),('REC-KINGSTON-DTX-64',6500),('REC-LOGITECH-MK270',23000),
  ('REC-TPLINK-AX23',48000),('REC-TPLINK-SG108',19000)
 ) f(sku,ttc) ON f.sku=v.sku
 WHERE g."legalName" LIKE 'DÉMO Exemple — %'
) b
CROSS JOIN (VALUES ('PUBLIC',1,1.0),('PROFESSIONAL',1,0.97),('PUBLIC',5,0.88)) t(audience,seuil,coef)
CROSS JOIN cities c
WHERE c.active AND c."countryCode"='ML' AND c.name NOT LIKE '%DÉMO%' AND (t.seuil=1 OR b.nom LIKE '%Volume');

INSERT INTO supplier_delivery_rules (id,"offerId","zoneId",active,currency,"fixedNet","perUnitNet","taxRate","minDays","maxDays")
SELECT gen_random_uuid(),o.id,z.id,true,'XOF',
 CASE WHEN g."legalName" LIKE '%Express' THEN 7500 WHEN g."legalName" LIKE '%Prix bas' THEN 5000 ELSE 3500 END+CASE WHEN c.name='Bamako' THEN 0 ELSE 4000 END,
 0,0.18,
 CASE WHEN g."legalName" LIKE '%Express' THEN 1 WHEN g."legalName" LIKE '%Prix bas' THEN 4 ELSE 2 END+CASE WHEN c.name='Bamako' THEN 0 ELSE 2 END,
 CASE WHEN g."legalName" LIKE '%Express' THEN 1 WHEN g."legalName" LIKE '%Prix bas' THEN 7 ELSE 4 END+CASE WHEN c.name='Bamako' THEN 0 ELSE 3 END
FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" CROSS JOIN delivery_zones z JOIN cities c ON c.id=z."cityId"
WHERE g."legalName" LIKE 'DÉMO Exemple — %' AND z.active AND c.active AND c."countryCode"='ML' AND c.name NOT LIKE '%DÉMO%';
