-- AlterTable
ALTER TABLE "requirements" ADD COLUMN     "parent_id" TEXT;

-- CreateIndex
CREATE INDEX "requirements_parent_id_idx" ON "requirements"("parent_id");

-- AddForeignKey
ALTER TABLE "requirements" ADD CONSTRAINT "requirements_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
