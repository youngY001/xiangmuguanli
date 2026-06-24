/*
  Warnings:

  - You are about to drop the column `entityType` on the `custom_fields` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "custom_fields" DROP COLUMN "entityType",
ADD COLUMN     "entity_type" TEXT NOT NULL DEFAULT 'task';
