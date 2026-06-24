-- AlterEnum
ALTER TYPE "SystemModule" ADD VALUE 'SCHEME_MANAGEMENT';

-- AlterTable
ALTER TABLE "cost_entries" ADD COLUMN     "approver_id" TEXT;

-- CreateTable
CREATE TABLE "schemes" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT,
    "content_html" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "category" TEXT DEFAULT 'general',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT,
    "reviewer_id" TEXT,
    "review_note" TEXT,
    "submitted_at" TIMESTAMP(3),
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "schemes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheme_versions" (
    "id" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT,
    "content_html" TEXT,
    "flowchart_snap" TEXT,
    "version" INTEGER NOT NULL,
    "change_note" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheme_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheme_flowcharts" (
    "id" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "nodes_data" TEXT NOT NULL,
    "edges_data" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheme_flowcharts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheme_associations" (
    "id" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "entity_name" TEXT,
    "note" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheme_associations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheme_reviews" (
    "id" TEXT NOT NULL,
    "scheme_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "review_note" TEXT,
    "reviewer_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheme_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "schemes_project_id_deleted_at_idx" ON "schemes"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "schemes_status_idx" ON "schemes"("status");

-- CreateIndex
CREATE INDEX "scheme_versions_scheme_id_version_idx" ON "scheme_versions"("scheme_id", "version");

-- CreateIndex
CREATE INDEX "scheme_flowcharts_scheme_id_idx" ON "scheme_flowcharts"("scheme_id");

-- CreateIndex
CREATE INDEX "scheme_associations_scheme_id_idx" ON "scheme_associations"("scheme_id");

-- CreateIndex
CREATE INDEX "scheme_associations_entity_type_entity_id_idx" ON "scheme_associations"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheme_associations_scheme_id_entity_type_entity_id_key" ON "scheme_associations"("scheme_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "scheme_reviews_scheme_id_idx" ON "scheme_reviews"("scheme_id");

-- CreateIndex
CREATE INDEX "scheme_reviews_reviewer_id_idx" ON "scheme_reviews"("reviewer_id");

-- AddForeignKey
ALTER TABLE "cost_entries" ADD CONSTRAINT "cost_entries_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_versions" ADD CONSTRAINT "scheme_versions_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_versions" ADD CONSTRAINT "scheme_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_flowcharts" ADD CONSTRAINT "scheme_flowcharts_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_associations" ADD CONSTRAINT "scheme_associations_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_associations" ADD CONSTRAINT "scheme_associations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_reviews" ADD CONSTRAINT "scheme_reviews_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "schemes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheme_reviews" ADD CONSTRAINT "scheme_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
