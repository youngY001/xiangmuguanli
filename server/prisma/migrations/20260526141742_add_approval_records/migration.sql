-- AlterTable
ALTER TABLE "cost_entries" ADD COLUMN     "category_id" TEXT,
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "is_recurring" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_recurred_at" TIMESTAMP(3),
ADD COLUMN     "recurring_interval" TEXT;

-- AlterTable
ALTER TABLE "milestones" ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'medium',
ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "requirements" ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "milestone_dependencies" (
    "id" TEXT NOT NULL,
    "predecessor_id" TEXT NOT NULL,
    "successor_id" TEXT NOT NULL,

    CONSTRAINT "milestone_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_categories" (
    "id" TEXT NOT NULL,
    "budget_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#1677ff',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_records" (
    "id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "entity_name" TEXT,
    "project_id" TEXT,
    "result" TEXT NOT NULL,
    "review_note" TEXT,
    "approver_id" TEXT NOT NULL,
    "modified_from" TEXT,
    "modified_by" TEXT,
    "modified_at" TIMESTAMP(3),
    "modify_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "milestone_dependencies_predecessor_id_successor_id_key" ON "milestone_dependencies"("predecessor_id", "successor_id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_categories_budget_id_name_key" ON "budget_categories"("budget_id", "name");

-- CreateIndex
CREATE INDEX "approval_records_entity_type_entity_id_idx" ON "approval_records"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "approval_records_project_id_idx" ON "approval_records"("project_id");

-- CreateIndex
CREATE INDEX "approval_records_approver_id_idx" ON "approval_records"("approver_id");

-- CreateIndex
CREATE INDEX "approval_records_created_at_idx" ON "approval_records"("created_at");

-- CreateIndex
CREATE INDEX "cost_entries_budget_id_category_idx" ON "cost_entries"("budget_id", "category");

-- CreateIndex
CREATE INDEX "cost_entries_category_id_idx" ON "cost_entries"("category_id");

-- CreateIndex
CREATE INDEX "milestones_project_id_priority_idx" ON "milestones"("project_id", "priority");

-- AddForeignKey
ALTER TABLE "milestone_dependencies" ADD CONSTRAINT "milestone_dependencies_predecessor_id_fkey" FOREIGN KEY ("predecessor_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_dependencies" ADD CONSTRAINT "milestone_dependencies_successor_id_fkey" FOREIGN KEY ("successor_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_budget_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_entries" ADD CONSTRAINT "cost_entries_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "budget_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_records" ADD CONSTRAINT "approval_records_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_records" ADD CONSTRAINT "approval_records_modified_by_fkey" FOREIGN KEY ("modified_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
