# Audit et spécifications fonctionnelles

État du code local au 14 novembre 2026, commit de départ `bebd528`. Aucun inventaire distant de production effectué pendant cet audit. Les constats documentaires ne sont pas une nouvelle recette distante.

## 1. Existant vérifié

| Domaine | Preuves locales | Réutilisation et écarts |
| --- | --- | --- |
| Comptes | `src/lib/auth/options.ts`, `src/lib/auth/email.ts`, `/connexion`, `/compte` | NextAuth v4, PrismaAdapter, sessions en base, lien de 15 minutes. Brevo est le transport e-mail, pas un second système d'identité. |
| Organisations/RBAC | `prisma/schema.prisma`, `src/lib/permissions/index.ts` | Organisation acheteuse et/ou fournisseur, appartenance multiple active, rôles cumulables, permissions par rôle et rôles plateforme déjà présents. Manquent gestion des membres/invitations, départements, exceptions individuelles, périmètre pays et autorisations métier Procurement. |
| Accès professionnel | `requireProfessionalBuyer`, `/api/account/organizations` | Vérifie membre actif, entreprise vérifiée, permission `comparison:professional`, séparation DÉMO. Ne constitue pas un moteur général de permissions organisationnelles. |
| Catalogue | `public-catalog.ts`, `admin-catalog.ts`, `features/catalog/search.ts` | Produits/variantes, catégories, marques, unités, conditionnements, identifiants, attributs texte. Pas de définitions typées par catégorie ni de matching d'exigences. |
| Comparaison | `features/comparison/engine.ts`, `services/comparison.ts` | Une variante, quantité, ville, zone, audience, paliers, validité, taxes, livraison, stock disponible, classement TTC et délai. Identifiants publics opaques. Pas de panier de besoins, devis externe ou garantie comparée. |
| Commerce admin | `services/commerce.ts`, `/admin/offres` | Fournisseurs, validation, zones, prix publics/pro, stock, historique et audit transactionnels ; contrôle de version. Administration plateforme, pas portail fournisseur autonome. Édition multi-zone explicitement refusée. |
| Imports | `services/imports.ts`, `catalog-imports.ts`, routes admin | CSV privé, empreinte, mapping, rapprochement humain, validation et publication distinctes, révision, transaction sérialisable, idempotence et provenance immuable. 5 Mo/10 000 lignes à l'analyse ; 250 lignes retenues à la publication. |
| XLS | `scripts/import-csv`, `docs/incoming-xls.md` | Conversion/analyse de sources historiques hors interface. Aucun import commercial XLS/XLSX générique dans le portail. |
| Commandes | schéma principal, migration `202611130001_orders`, `tests/integration/orders-proposal.test.ts` | Quatre tables, snapshots, réservations, transitions DRAFT/RESERVED/CANCELLED/EXPIRED, triggers de totaux et idempotence. Pas de checkout applicatif, API privée de commande ni exécution fournisseur opérationnelle. |
| Stockage | `src/lib/storage/index.ts`, route de source d'import | Objets privés S3, clés CSV par empreinte ; accès contrôlé par les routes. À étendre avec propriétaire organisationnel et quarantaine documentaire. |
| Audit | `AuditLog`, historiques de prix/import | Réutilisable, mais sans portée organisationnelle explicite et acteur humain obligatoire ; événements système futurs à concevoir. |

## 2. Divergences documentaires

`docs/archive/commercial-handoff.md` décrit le 12 novembre : absence de déploiement confirmé, lot READY, gestion commerciale restante. `docs/deployment.md` documente ensuite Vercel et l'approbation du schéma commandes ; `docs/catalog-import.md` documente la publication du 13 novembre : 40 références, zéro offre commerciale active à ce contrôle. Ces nombres ne sont pas un inventaire actualisé.

`docs/archive/orders-proposal.md` et le commentaire « fragment proposé » du schéma sont obsolètes sur l'intégration locale : les modèles et la migration sont désormais dans les fichiers principaux. Leur présence ne prouve pas leur état d'application distant. `docs/archive/roadmap.md` décrit une ancienne numérotation : la nouvelle phase 0 est l'audit Procurement, pas un redémarrage du projet.

## 3. Phase 1 — identités et autorisations

Réutiliser `Organization`, `OrganizationMember`, `Role`, `Permission`, `MemberRole`, `RolePermission`, `PlatformUserRole`. Ajouter le choix explicite de l'organisation active, membres/invitations révocables, départements et permissions individuelles bornées. Ne jamais déduire l'autorisation du seul identifiant envoyé par le navigateur.

Matrice initiale proposée, droits cumulables mais plafonds financiers toujours applicables :

| Rôle | Responsabilité et limites |
| --- | --- |
| Administrateur entreprise | Membres, départements et politiques ; pas d'approbation financière illimitée implicite |
| Responsable achats | Consultations, supervision et approbation selon politique |
| Operational Buyer | Prépare besoins, devis et soumission ; pas d'auto-approbation par défaut |
| DAF | Budgets, contrôle financier, décision dans son périmètre |
| Demandeur interne | Crée ses besoins, consulte ses demandes ; visibilité élargie explicite |
| Auditeur | Lecture et export autorisés, aucune mutation |
| Administrateur fournisseur | Membres fournisseur et ensemble des opérations de son organisation |
| Gestionnaire catalogue | Produits/offres/prix/imports autorisés, pas de décision financière acheteur |
| Commercial fournisseur | Réponses aux consultations et conditions commerciales |
| Logistique fournisseur | Disponibilité, livraison et suivi autorisé |
| Super-administrateur | Administration plateforme explicite et auditée |
| Responsable pays | Opérations limitées aux pays attribués |
| Opérateur commercial | Validation fournisseur/offres selon permissions attribuées |
| Support | Diagnostic avec accès minimal ; pas de lecture documentaire privée par défaut |
| Finance plateforme | Facturation/rapprochement futurs ; pas d'approbation acheteur implicite |

Permissions proposées : `members:manage`, `policies:manage`, `requests:create/read/update/submit`, `quotes:manage`, `comparisons:read`, `approvals:decide`, `budgets:manage`, `templates:manage`, `documents:read`, `orders:prepare/execute`, `audit:read`. Décliner les portées propre/département/organisation et les domaines fournisseur/plateforme, sans attribuer de nouveaux droits aux comptes existants automatiquement.

Critères : un utilisateur membre de A et B change de contexte sans fuite ; membre révoqué refusé au prochain appel ; un ID de document/ligne de B transmis depuis A échoue ; un OB sans plafond suffisant ne valide pas ; deux décisions concurrentes ne font avancer qu'une fois ; toutes les décisions sont historisées. Tester aussi les listes, exports, téléchargements et jobs.

## 4. Phase 2 — besoins en deux étapes

Étape A : créer un brouillon nommé, ajouter produit/catégorie ou texte libre, quantité positive et unité/conditionnement explicites, modifier/supprimer les lignes, importer une liste structurée avec aperçu, sauvegarder/reprendre. Une ligne sans produit reste valide comme besoin non résolu. Import CSV déterministe initial ; autres formats et extraction assistée en phase 6.

Étape B : formulaires par catégorie. Informatique : RAM/stockage minimum avec unités, processeur, connectivité, usage, garantie ; fournitures : matière, dimensions, nombre par boîte, compatibilité. Marque exigée ou préférée, budget et délai complètent la ligne. Chaque exigence porte type, opérateur, valeur/unité et caractère obligatoire ou préféré.

Un attribut absent ou issu d'une description historique non vérifiée signifie « inconnu », jamais « conforme ». Résultats : EXACT, EQUIVALENT_PROPOSE, INCOMPATIBLE, INFORMATION_MANQUANTE ; raisons et provenance conservées. L'équivalent exige une validation humaine, le produit introuvable reste visible. Modifier une exigence invalide les résultats antérieurs.

Recette : liste ordinateur/clavier/souris/imprimante/trombones avec formulaires distincts, reprise persistante, révision concurrente refusée, conditionnements incompatibles signalés, exigence obligatoire inconnue non satisfaite, produit introuvable sans substitution silencieuse.

## 5. Phase 3 — devis et comparaison privés

Créer un devis manuel ou déposer PDF, XLS/XLSX, CSV. Le document est consultable uniquement dans l'organisation cliente ; l'extraction préremplit un brouillon à vérifier. Un PDF scanné sans OCR disponible affiche une limite et permet la saisie manuelle. Les données fournisseur externes ne deviennent jamais des offres publiques automatiquement.

Renseigner provenance, fournisseur déclaré, numéro/date/validité, devise, taxes explicites, lignes, conditionnement, quantité, livraison, garantie, délai et conditions. Associer chaque ligne à un besoin ; traiter les lignes non associées et plusieurs lignes pour un besoin sans double comptage.

Comparer à quantité, destination, unité et périmètre identiques : HT, taxes, TTC, livraison allouée sans duplication, garantie, délai, conformité et validité. Coût inconnu n'est pas zéro. Devise différente sans conversion approuvée, taxe inconnue, couverture partielle ou conditionnement incompatible rendent l'offre non comparable pour le classement global. Afficher séparément le détail et les raisons. Pas de commission implicite sur devis externe.

Capturer un dossier versionné : besoins, offres datées, pièces autorisées, règles de calcul, classement expliqué et validation. Une offre actualisée ne réécrit pas le dossier précédent. Export CSV et dossier PDF proposés, avec échappement des formules CSV et contrôle serveur à chaque export.

Recette : import et correction, association, comparaison multi-fournisseurs, égalité de totaux, frais communs, devis périmé, comparaison partielle clairement signalée, téléchargement/export inter-organisations refusé.

## 6. Phase 4 — portail fournisseur

Espace privé pour catalogue, offres, tarifs publics/pro, paliers et remises partenaires explicites, disponibilité, zones, consultations et commandes réellement attribuées. Une commande externe non passée par Atoutprix n'apparaît pas automatiquement. Les réponses fournisseur à une consultation sont privées, versionnées et rattachées à l'organisation cliente destinataire.

Modes de disponibilité : IN_STOCK (quantité disponible vérifiée), ON_DEMAND (conditions/délai, confirmation nécessaire), CONFIRMATION_REQUIRED (attente), EXTERNAL_MANAGED (provenance et fraîcheur externe). Aucun mode ne vaut stock infini. Le comparateur public actuel reste inchangé tant que l'extension d'éligibilité n'est pas validée ; distinguer comparabilité indicative et possibilité de commander.

Imports CSV/XLS/XLSX : aperçu, mapping versionné, types, validation, déduplication par organisation et SKU, rapport d'erreurs, historique, import différentiel. Une ligne absente ne supprime rien par défaut. Publication atomique par lot borné ; fractionnement explicite des gros lots. Prix modifiés historisés et commandes existantes immuables. Préparer une interface ERP par logiciel/version sans annoncer une compatibilité Sage universelle.

Recette : refus d'accès fournisseur croisé, réimport idempotent, conflit concurrent, historique avant/après, prix de commande inchangé, disponibilité sur commande clairement affichée.

## 7. Phase 5 — modèles et approbations

Modèles nommés, modifiables, duplicables, archivables, partagés dans l'organisation. Une utilisation copie une version ; modifier le modèle ne modifie pas un dossier lancé. Lancement d'une consultation puis soumission d'un dossier complet et chiffré.

Un seul moteur d'approbation : politiques par département, devise et seuil TTC livraison incluse, étapes ordonnées, approbateurs autorisés, rejet motivé ou demande de modification. Aucun seuil réel n'est fixé ici. États proposés : DRAFT → SUBMITTED → IN_REVIEW → APPROVED / REJECTED / CHANGES_REQUESTED ; nouvelle version après correction. Une approbation ne constitue pas un paiement.

La soumission fige version, montant, politique et pièces. Toute modification de prix, quantité, fournisseur ou contraintes exige une nouvelle approbation. Interdire l'auto-approbation par défaut ; absence de politique ou d'approbateur bloque l'exécution. Notifications via boîte d'envoi transactionnelle, sans multiplier les envois lors des retries.

Budgets proposés : enveloppes par organisation/département/période/devise, engagements distincts des dépenses, mises à jour transactionnelles et libération idempotente. Le budget seul ne donne aucun droit d'achat. Reporting filtré par organisation, avec distinction estimé/engagé/dépensé.

Recette : seuil exact, plusieurs niveaux, rôle révoqué, rejet, demande de correction, conflit de décision, dépassement budgétaire concurrent, notification rejouée, refus d'exécuter une version non approuvée.

## 8. Phase 6 — assistance IA

Interfaces séparées : AIProvider, DocumentExtractionService, RequirementParsingService, ProductMatchingService, PurchaseSuggestionService. Texte/CSV/XLS/XLSX/PDF/DOCX produisent des sorties JSON validées Zod, valeurs sourcées et incertitudes par champ. Aucun fournisseur IA connecté avant accord sur configuration, coûts et confidentialité.

Pipeline : autorisation → dépôt privé borné/quarantaine → extraction isolée → parsing → proposition → correction → validation humaine → comparaison. Les documents sont des données non fiables : aucune instruction embarquée n'accorde d'outil, accès externe ou droit d'achat. Pas d'exécution de macros ni de liens externes. Les prix/stocks viennent uniquement des sources autorisées datées.

Limites proposées : 5 Mo CSV, 10 Mo par document bureautique/PDF, 100 pages PDF et 10 000 lignes ; plafonds de décompression, temps CPU et tokens indépendants. Ces nouveaux plafonds restent à valider. Journaliser version de modèle, source, coûts mesurés, suggestions et validation sans copier inutilement les documents sensibles dans les logs.

Recette : extraction, format incorrect, document malveillant, incertitudes, correction, fournisseur indisponible, dépassement de coût, validation humaine requise et impossibilité d'appeler directement une commande.

## 9. Phase 7 — programmation

Modes REMINDER, PREPARE_FOR_APPROVAL, AUTHORIZED_EXECUTION. Fuseau et heure locale explicites, prochaine occurrence et politique de rattrapage visibles ; suspension/révocation immédiates. Limites : budget/prix/quantité, fournisseurs autorisés, délai, durée de validité et autorisation active.

Clé unique (programmation, occurrence UTC). Le job acquiert l'occurrence, recontrôle membre/autorisation/politique/prix/stock puis écrit résultat et lien de commande dans une transaction. Retries reprennent la même exécution ; appels externes via outbox et clé d'idempotence. Aucune double commande après crash. Au lancement, seuls rappel/préparation peuvent être activés ; l'exécution réelle demeure verrouillée jusqu'à recette paiements, approbations et stock. Pas d'autorisation permanente de débit.

## 10. Phase 8 — modules distincts

ERP : connexions par version, mapping, curseurs, journaux, retries, import produits/stocks et export commandes. Location : articles, calendrier de disponibilité, durée, tarif, caution, contrat, maintenance et restitution. Monétisation : contrats, commissions explicites, abonnements, factures, reversements et litiges. Ce sont des frontières de modules, pas des fonctionnalités acquises ; aucune migration ni paiement réel pour ces modules dans le MVP proposé.
