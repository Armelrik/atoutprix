-- Accessoires inclus dans le prix d'une offre, copiés sur la ligne commandée.
-- Ajout seul : les offres et commandes existantes restent « non précisé ».
ALTER TABLE supplier_offers ADD COLUMN accessories text[] NOT NULL DEFAULT '{}' CHECK(cardinality(accessories)<=20);
ALTER TABLE purchase_order_lines ADD COLUMN accessories text[] NOT NULL DEFAULT '{}' CHECK(cardinality(accessories)<=20);
