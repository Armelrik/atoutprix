-- Produits récents du catalogue public. Modèles réels, configurations vérifiées
-- en décembre 2026 sur des fiches de fabricants ou, à défaut, de revendeurs.
-- Aucun prix ici. Rejouable : une référence déjà présente n'est pas modifiée.
-- Identifiants stables, au format UUID v4 exigé par le site.
INSERT INTO brands (id,name,slug)
SELECT overlay(overlay(md5('marque:'||n) placing '4' from 13) placing '8' from 17)::uuid,n,lower(n) FROM unnest(ARRAY['HP','Lenovo','Asus','Dell','Apple','Samsung','Tecno','Xiaomi','Epson','Canon','Seagate','Kingston','Logitech','TP-Link']) n
ON CONFLICT (slug) DO NOTHING;

WITH liste(sku,marque,nom,details) AS (VALUES
('REC-HP-250-G10','HP','Ordinateur portable HP 250 G10, 15,6 pouces, Core i5, RAM 8 Go, SSD 512 Go','Processeur Intel Core i5-1335U. Écran Full HD 1920 x 1080.'),
('REC-LENOVO-V15-G4','Lenovo','Ordinateur portable Lenovo V15 G4 IRU, 15,6 pouces, Core i5, RAM 8 Go, SSD 512 Go','Processeur Intel Core i5-13420H. Écran Full HD 1920 x 1080.'),
('REC-LENOVO-E14-G6','Lenovo','Ordinateur portable Lenovo ThinkPad E14 Gen 6, 14 pouces, Core Ultra 5, RAM 16 Go, SSD 512 Go','Processeur Intel Core Ultra 5 125U. Écran WUXGA.'),
('REC-ASUS-X1504VA','Asus','Ordinateur portable Asus Vivobook 15 X1504VA, 15,6 pouces, Core i5, RAM 8 Go, SSD 512 Go','Processeur Intel Core i5-1334U. Écran Full HD 1920 x 1080.'),
('REC-APPLE-MBA13-M4','Apple','Ordinateur portable Apple MacBook Air 13 M4, RAM 16 Go, SSD 256 Go','Modèle 2025, puce Apple M4. Écran Liquid Retina 2560 x 1664.'),
('REC-HP-290-G9','HP','Ordinateur de bureau HP Pro Tower 290 G9, Core i5, RAM 8 Go, SSD 512 Go','Processeur Intel Core i5-13500. Unité centrale seule.'),
('REC-DELL-7020-SFF','Dell','Ordinateur de bureau Dell OptiPlex 7020 Plus SFF, Core i5, RAM 16 Go, SSD 512 Go','Processeur Intel Core i5-14500. Unité centrale seule, format compact.'),
('REC-SAMSUNG-TAB-A9P','Samsung','Tablette Samsung Galaxy Tab A9+, 11 pouces, RAM 4 Go, stockage 64 Go','Écran 1920 x 1200. Emplacement pour carte microSD.'),
('REC-APPLE-IPAD-A16','Apple','Tablette Apple iPad A16, 11 pouces, stockage 128 Go, Wi-Fi','Modèle 2025, 11e génération. Écran Liquid Retina 2360 x 1640.'),
('REC-SAMSUNG-A16','Samsung','Smartphone Samsung Galaxy A16 LTE, 6,7 pouces, RAM 4 Go, stockage 128 Go','Écran Super AMOLED Full HD+. Batterie 5 000 mAh.'),
('REC-TECNO-SPARK-30C','Tecno','Smartphone Tecno Spark 30C 4G, 6,67 pouces, RAM 4 Go, stockage 128 Go','Écran LCD 120 Hz. Batterie 5 000 mAh.'),
('REC-XIAOMI-RN14','Xiaomi','Smartphone Xiaomi Redmi Note 14 4G, 6,67 pouces, RAM 8 Go, stockage 256 Go','Écran AMOLED 120 Hz. Batterie 5 500 mAh.'),
('REC-DELL-P2425H','Dell','Écran Dell P2425H, 23,8 pouces, Full HD IPS','Résolution 1920 x 1080, 100 Hz. Prises HDMI, DisplayPort et VGA. Pied réglable en hauteur.'),
('REC-EPSON-CO-W01','Epson','Vidéoprojecteur Epson CO-W01, WXGA, 3 000 lumens','Technologie 3LCD, résolution 1280 x 800, prise HDMI.'),
('REC-HP-M111W','HP','Imprimante laser monochrome HP LaserJet M111w, A4, Wi-Fi','Jusqu’à 22 pages par minute. Utilise le toner HP 150A.'),
('REC-HP-4103FDN','HP','Imprimante multifonction laser monochrome HP LaserJet Pro MFP 4103fdn, A4','Impression, copie, numérisation et fax. Recto verso automatique, réseau Ethernet. Jusqu’à 40 pages par minute.'),
('REC-CANON-LBP646CDW','Canon','Imprimante laser couleur Canon i-SENSYS LBP646Cdw, A4, Wi-Fi','Recto verso automatique. Jusqu’à 25 pages par minute.'),
('REC-EPSON-L3250','Epson','Imprimante multifonction jet d’encre couleur Epson EcoTank L3250, A4, Wi-Fi','Impression, copie et numérisation. Réservoirs rechargeables, bouteilles Epson 103.'),
('REC-HP-W1500A','HP','Toner HP 150A noir (W1500A)','Environ 975 pages. Pour HP LaserJet M111w.'),
('REC-EPSON-103-NOIR','Epson','Bouteille d’encre Epson 103 noire, 65 ml','Référence C13T00S14A. Pour Epson EcoTank L3250.'),
('REC-SAMSUNG-T7-1T','Samsung','Disque SSD externe Samsung T7, SSD 1 To','USB 3.2 Gen 2, lecture jusqu’à 1 050 Mo/s.'),
('REC-SEAGATE-EXP-2T','Seagate','Disque dur externe Seagate Expansion, disque 2 To','Référence STKM2000400, USB 3.0.'),
('REC-KINGSTON-DTX-64','Kingston','Clé USB Kingston DataTraveler Exodia 64 Go','Référence DTX/64GB, USB 3.2 Gen 1.'),
('REC-LOGITECH-MK270','Logitech','Clavier et souris sans fil Logitech MK270, AZERTY','Un seul récepteur USB pour les deux, portée 10 m.'),
('REC-TPLINK-AX23','TP-Link','Routeur Wi-Fi 6 TP-Link Archer AX23, AX1800','Double bande, 4 ports réseau Gigabit et 1 port Internet Gigabit.'),
('REC-TPLINK-SG108','TP-Link','Switch TP-Link TL-SG108, 8 ports Gigabit','Commutateur de bureau non administrable, sans ventilateur.')
), produits AS (
 INSERT INTO products (id,name,slug,description,"categoryId","brandId",active)
 SELECT overlay(overlay(md5('produit:'||l.sku) placing '4' from 13) placing '8' from 17)::uuid,l.nom,lower(l.sku),l.details||' Configuration à confirmer auprès du fournisseur.',
  (SELECT id FROM categories WHERE name='Informatique'),(SELECT id FROM brands WHERE slug=lower(l.marque)),true
 FROM liste l
 ON CONFLICT (slug) DO NOTHING
 RETURNING id,slug
)
INSERT INTO product_variants (id,"productId",sku,label,unit,"packSize",active)
SELECT overlay(overlay(md5('variante:'||upper(slug)) placing '4' from 13) placing '8' from 17)::uuid,id,upper(slug),'Unité','Unité',1,true FROM produits;
