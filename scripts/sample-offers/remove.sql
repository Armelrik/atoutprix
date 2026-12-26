-- Retire toutes les offres d'exemple. Aucune autre donnée n'est touchée.
DELETE FROM supplier_offer_prices WHERE "offerId" IN (SELECT o.id FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" WHERE g."legalName" LIKE 'DÉMO Exemple — %');
DELETE FROM supplier_delivery_rules WHERE "offerId" IN (SELECT o.id FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" WHERE g."legalName" LIKE 'DÉMO Exemple — %');
DELETE FROM supplier_inventory WHERE "offerId" IN (SELECT o.id FROM supplier_offers o JOIN organizations g ON g.id=o."organizationId" WHERE g."legalName" LIKE 'DÉMO Exemple — %');
DELETE FROM supplier_offers WHERE "organizationId" IN (SELECT id FROM organizations WHERE "legalName" LIKE 'DÉMO Exemple — %');
DELETE FROM supplier_profiles WHERE "organizationId" IN (SELECT id FROM organizations WHERE "legalName" LIKE 'DÉMO Exemple — %');
DELETE FROM organizations WHERE "legalName" LIKE 'DÉMO Exemple — %';
