-- CreateIndex
CREATE INDEX "api_keys_key_prefix_is_active_idx" ON "api_keys"("key_prefix", "is_active");

-- CreateIndex
CREATE INDEX "budgets_project_id_idx" ON "budgets"("project_id");

-- CreateIndex
CREATE INDEX "cost_entries_budget_id_idx" ON "cost_entries"("budget_id");

-- CreateIndex
CREATE INDEX "discussion_replies_discussion_id_deleted_at_idx" ON "discussion_replies"("discussion_id", "deleted_at");

-- CreateIndex
CREATE INDEX "discussions_project_id_deleted_at_idx" ON "discussions"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "epics_project_id_deleted_at_idx" ON "epics"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "file_records_project_id_deleted_at_idx" ON "file_records"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "milestones_project_id_deleted_at_idx" ON "milestones"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "project_members_user_id_idx" ON "project_members"("user_id");

-- CreateIndex
CREATE INDEX "requirements_project_id_deleted_at_idx" ON "requirements"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "requirements_status_idx" ON "requirements"("status");

-- CreateIndex
CREATE INDEX "sprints_project_id_deleted_at_idx" ON "sprints"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "task_assignees_user_id_idx" ON "task_assignees"("user_id");

-- CreateIndex
CREATE INDEX "task_comments_task_id_idx" ON "task_comments"("task_id");

-- CreateIndex
CREATE INDEX "tasks_project_id_deleted_at_idx" ON "tasks"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_status_idx" ON "tasks"("status");

-- CreateIndex
CREATE INDEX "tasks_sprint_id_idx" ON "tasks"("sprint_id");

-- CreateIndex
CREATE INDEX "tasks_milestone_id_idx" ON "tasks"("milestone_id");

-- CreateIndex
CREATE INDEX "tasks_parent_id_idx" ON "tasks"("parent_id");

-- CreateIndex
CREATE INDEX "time_entries_task_id_idx" ON "time_entries"("task_id");

-- CreateIndex
CREATE INDEX "time_entries_user_id_idx" ON "time_entries"("user_id");

-- CreateIndex
CREATE INDEX "wiki_pages_project_id_deleted_at_idx" ON "wiki_pages"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "wiki_pages_parent_id_idx" ON "wiki_pages"("parent_id");
