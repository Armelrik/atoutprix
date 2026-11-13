-- AlterEnum
ALTER TYPE "ImportStatus" ADD VALUE 'APPLIED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ImportRowStatus" ADD VALUE 'APPLIED';
ALTER TYPE "ImportRowStatus" ADD VALUE 'SKIPPED';

-- AlterTable
ALTER TABLE "import_batches" ADD COLUMN     "appliedAt" TIMESTAMPTZ(3),
ADD COLUMN     "catalogMapping" JSONB,
ADD COLUMN     "result" JSONB,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "import_rows" ADD COLUMN     "appliedAt" TIMESTAMPTZ(3),
ADD COLUMN     "productVariantId" UUID,
ADD COLUMN     "resolution" JSONB;

-- CreateIndex
CREATE INDEX "import_rows_productVariantId_idx" ON "import_rows"("productVariantId");

-- AddForeignKey
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_productVariantId_fkey" FOREIGN KEY ("productVariantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Les valeurs enum sont comparées comme texte pour permettre l'application transactionnelle.
ALTER TABLE import_batches ADD CONSTRAINT import_revision_nonnegative CHECK (revision >= 0);
ALTER TABLE import_batches ADD CONSTRAINT import_publication_complete CHECK (
 (status::text = 'APPLIED' AND "appliedAt" IS NOT NULL AND result IS NOT NULL AND "catalogMapping" IS NOT NULL AND "reviewedAt" IS NOT NULL)
 OR (status::text <> 'APPLIED' AND "appliedAt" IS NULL AND result IS NULL)
);
ALTER TABLE import_rows ADD CONSTRAINT import_row_publication_complete CHECK (
 (status::text = 'APPLIED' AND "appliedAt" IS NOT NULL AND "productVariantId" IS NOT NULL AND resolution IS NOT NULL)
 OR (status::text = 'SKIPPED' AND "appliedAt" IS NOT NULL AND "productVariantId" IS NULL AND resolution IS NOT NULL)
 OR (status::text NOT IN ('APPLIED','SKIPPED') AND "appliedAt" IS NULL AND "productVariantId" IS NULL)
);
CREATE FUNCTION protect_published_import() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status::text IN ('APPLIED','SKIPPED') THEN
  RAISE EXCEPTION 'Published import records are immutable';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER published_batch_immutable BEFORE UPDATE OR DELETE ON import_batches FOR EACH ROW EXECUTE FUNCTION protect_published_import();
CREATE TRIGGER published_row_immutable BEFORE UPDATE OR DELETE ON import_rows FOR EACH ROW EXECUTE FUNCTION protect_published_import();
CREATE FUNCTION protect_import_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.raw IS DISTINCT FROM OLD.raw OR NEW.fingerprint IS DISTINCT FROM OLD.fingerprint
 OR NEW."batchId" IS DISTINCT FROM OLD."batchId" OR NEW."rowNumber" IS DISTINCT FROM OLD."rowNumber" THEN
  RAISE EXCEPTION 'Import source provenance is immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER import_source_immutable BEFORE UPDATE ON import_rows FOR EACH ROW EXECUTE FUNCTION protect_import_source();
