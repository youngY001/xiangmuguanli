/*
  Warnings:

  - Added the required column `updated_at` to the `file_records` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "file_records" ADD COLUMN     "access_level" TEXT NOT NULL DEFAULT 'project',
ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'other',
ADD COLUMN     "description" TEXT,
ADD COLUMN     "parent_file_id" TEXT,
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "file_records_category_idx" ON "file_records"("category");

-- CreateIndex
CREATE INDEX "file_records_access_level_idx" ON "file_records"("access_level");

-- CreateIndex
CREATE INDEX "file_records_parent_file_id_idx" ON "file_records"("parent_file_id");

-- CreateIndex
CREATE INDEX "file_records_project_id_category_idx" ON "file_records"("project_id", "category");

-- AddForeignKey
ALTER TABLE "file_records" ADD CONSTRAINT "file_records_parent_file_id_fkey" FOREIGN KEY ("parent_file_id") REFERENCES "file_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;
