-- AlterTable
ALTER TABLE "discussions" ADD COLUMN     "is_resolved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "view_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "milestones" ADD COLUMN     "actual_end_date" TIMESTAMP(3),
ADD COLUMN     "actual_start_date" TIMESTAMP(3),
ADD COLUMN     "description" TEXT,
ADD COLUMN     "progress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "tasks" ALTER COLUMN "priority" SET DEFAULT 'medium';

-- CreateIndex
CREATE INDEX "discussions_project_id_category_idx" ON "discussions"("project_id", "category");

-- CreateIndex
CREATE INDEX "milestones_project_id_sort_order_idx" ON "milestones"("project_id", "sort_order");
