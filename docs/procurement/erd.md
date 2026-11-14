# Modèle métier cible et ERD

Proposition logique de phase 0. Les noms existants sont conservés ; les relations ci-dessous ne constituent pas une migration. Les modules 6–8 sont différés.

## Identité et approbations

```mermaid
erDiagram
  User ||--o{ OrganizationMember : appartient
  Organization ||--o{ OrganizationMember : accueille
  OrganizationMember ||--o{ MemberRole : cumule
  Role ||--o{ MemberRole : attribue
  Role ||--o{ RolePermission : autorise
  Permission ||--o{ RolePermission : definit
  OrganizationMember ||--o{ MemberPermission : exception
  Permission ||--o{ MemberPermission : porte
  Organization ||--o{ Department : organise
  Department o|--o{ OrganizationMember : rattache
  Organization ||--o{ ApprovalPolicy : configure
  ApprovalPolicy ||--|{ ApprovalStep : ordonne
  ApprovalPolicy ||--o{ ApprovalRequest : applique
  OrganizationMember ||--o{ ApprovalRequest : soumet
  ApprovalRequest ||--o{ ApprovalDecision : historise
  OrganizationMember ||--o{ ApprovalDecision : decide
```

`Organization`, `User`, `OrganizationMember`, `Role`, `Permission`, `MemberRole`, `RolePermission` existent. Les autres entités sont proposées. Une organisation peut être acheteuse et fournisseur. Les rôles plateforme restent reliés à User via PlatformUserRole ; ajouter une portée pays explicite pour les rôles limités.

Une politique est versionnée et contient devise, seuil minimum/maximum, département optionnel, étapes et règle de séparation des tâches. Une demande fige politique, version de dossier, montant, demandeur et état. Une décision conserve acteur, étape, motif et date. Les termes approval_workflows/instances/events de la phase 5 désignent ce même moteur, pas des tables concurrentes.

## Besoins et devis

```mermaid
erDiagram
  Organization ||--o{ PurchaseRequest : possede
  PurchaseRequest ||--|{ PurchaseRequestVersion : versionne
  PurchaseRequestVersion ||--|{ PurchaseRequestItem : contient
  Category ||--o{ CategoryAttributeDefinition : configure
  ProductAttribute ||--o{ CategoryAttributeDefinition : type
  PurchaseRequestItem ||--o{ PurchaseItemRequirement : exige
  CategoryAttributeDefinition ||--o{ PurchaseItemRequirement : structure
  PurchaseRequestItem ||--o{ ProductMatch : recherche
  ProductVariant ||--o{ ProductMatch : candidat
  Organization ||--o{ ExternalQuote : possede
  ExternalQuote ||--|{ ExternalQuoteItem : detaille
  ExternalQuote ||--o{ QuoteDocument : justifie
  ExternalQuoteItem ||--o{ QuoteItemAllocation : affecte
  PurchaseRequestItem ||--o{ QuoteItemAllocation : couvre
  PurchaseRequestVersion ||--o{ QuoteComparison : compare
  QuoteComparison ||--|{ ComparisonSnapshot : fige
  SupplierOffer o|--o{ ComparisonSnapshot : origine_interne
  ExternalQuoteItem o|--o{ ComparisonSnapshot : origine_externe
  QuoteComparison ||--o{ QuoteValidation : valide
  ApprovalRequest o|--|| QuoteComparison : examine
```

Les définitions d'attributs portent type, unité, opérateurs et valeurs autorisées. Les exigences distinguent obligatoire/préféré ; les matches conservent provenance, raisons et validation. Les documents portent organisation, clé privée, type, taille, empreinte et statut de contrôle. Une allocation indique quantité et unité et interdit de compter deux fois une ligne de devis. Un snapshot a une origine interne OU externe, jamais les deux ; les données commerciales sont figées indépendamment des sources.

## Réutilisation, consultation et exécution

```mermaid
erDiagram
  Organization ||--o{ PurchaseTemplate : partage
  PurchaseTemplate ||--|{ PurchaseTemplateVersion : versionne
  PurchaseTemplateVersion ||--|{ PurchaseTemplateItem : contient
  PurchaseTemplateVersion o|--o{ PurchaseRequest : initialise
  PurchaseRequest ||--o{ Consultation : lance
  Consultation ||--o{ ConsultationRecipient : invite
  Organization ||--o{ ConsultationRecipient : fournisseur
  ConsultationRecipient ||--o{ SupplierQuoteResponse : repond
  Organization ||--o{ Budget : alloue
  Budget ||--o{ BudgetCommitment : engage
  ApprovalRequest ||--o{ BudgetCommitment : autorise
  Organization ||--o{ PurchaseSchedule : programme
  PurchaseSchedule ||--o{ ScheduleExecution : declenche
  PurchaseAuthorization ||--o{ ScheduleExecution : borne
  ScheduleExecution ||--o{ ScheduleExecutionLog : journalise
  ScheduleExecution o|--o| PurchaseOrder : prepare
  PurchaseOrder ||--|{ SupplierOrder : repartit
  SupplierOrder ||--|{ PurchaseOrderLine : fige
  SupplierOffer ||--o{ PurchaseOrderLine : reference
  PurchaseOrderLine ||--o| StockReservation : reserve
```

PurchaseOrder, SupplierOrder, PurchaseOrderLine, StockReservation et SupplierOffer existent déjà. Une préparation programmée peut ne créer qu'un besoin ; aucune commande n'est obligatoire. Lien unique d'exécution vers commande pour interdire les doublons. Autorisation avec propriétaire, période de validité, limites monétaires/quantités/fournisseurs et révocation.

## Contraintes transversales

UUID, dates UTC, devise ISO et Decimal ; clés organisationnelles composites sur relations privées ; index organisation/statut/date ; révision optimiste ; aucune cascade de suppression des dossiers approuvés. Journal/outbox et traitements IA portent leur organisation et une clé d'idempotence. Les tables historiques de sources/prix restent séparées.

ERP, location, abonnements et commissions sont des modules à spécifier en phase 8 ; aucune table ni cardinalité contractuelle définitive n'est inventée ici.
