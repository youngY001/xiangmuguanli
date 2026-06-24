-- AlterTable
ALTER TABLE "defects" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "due_date" TIMESTAMP(3),
ADD COLUMN     "fixed_version" TEXT,
ADD COLUMN     "priority" TEXT NOT NULL DEFAULT 'medium',
ADD COLUMN     "resolution" TEXT,
ADD COLUMN     "version" TEXT;

-- CreateTable
CREATE TABLE "defect_comments" (
    "id" TEXT NOT NULL,
    "defect_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "parent_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "defect_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "defect_tags" (
    "id" TEXT NOT NULL,
    "defect_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,

    CONSTRAINT "defect_tags_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "defect_comments_defect_id_idx" ON "defect_comments"("defect_id");

-- CreateIndex
CREATE INDEX "defect_comments_parent_id_idx" ON "defect_comments"("parent_id");

-- CreateIndex
CREATE INDEX "defect_tags_defect_id_idx" ON "defect_tags"("defect_id");

-- CreateIndex
CREATE INDEX "defect_tags_tag_id_idx" ON "defect_tags"("tag_id");

-- CreateIndex
CREATE UNIQUE INDEX "defect_tags_defect_id_tag_id_key" ON "defect_tags"("defect_id", "tag_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "defects_assigned_to_id_idx" ON "defects"("assigned_to_id");

-- CreateIndex
CREATE INDEX "defects_deleted_at_idx" ON "defects"("deleted_at");

-- CreateIndex
CREATE INDEX "projects_status_deleted_at_idx" ON "projects"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_priority_idx" ON "tasks"("priority");

-- CreateIndex
CREATE INDEX "tasks_end_date_idx" ON "tasks"("end_date");

-- CreateIndex
CREATE INDEX "tasks_updated_at_idx" ON "tasks"("updated_at");

-- CreateIndex
CREATE INDEX "workflows_project_id_entity_type_is_default_idx" ON "workflows"("project_id", "entity_type", "is_default");

-- AddForeignKey
ALTER TABLE "defect_comments" ADD CONSTRAINT "defect_comments_defect_id_fkey" FOREIGN KEY ("defect_id") REFERENCES "defects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "defect_comments" ADD CONSTRAINT "defect_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "defect_comments" ADD CONSTRAINT "defect_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "defect_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "defect_tags" ADD CONSTRAINT "defect_tags_defect_id_fkey" FOREIGN KEY ("defect_id") REFERENCES "defects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "defect_tags" ADD CONSTRAINT "defect_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
