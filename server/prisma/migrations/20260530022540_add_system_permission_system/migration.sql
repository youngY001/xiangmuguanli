-- CreateEnum
CREATE TYPE "SystemModule" AS ENUM ('PROJECT_MANAGEMENT', 'REQUIREMENT_MANAGEMENT', 'TASK_MANAGEMENT', 'MILESTONE_MANAGEMENT', 'SPRINT_MANAGEMENT', 'WIKI_MANAGEMENT', 'REPORT_MANAGEMENT', 'USER_MANAGEMENT', 'ROLE_MANAGEMENT', 'TAG_MANAGEMENT', 'WORKFLOW_MANAGEMENT', 'FILE_MANAGEMENT', 'CALENDAR', 'DASHBOARD', 'ANALYTICS', 'DISCUSSIONS', 'BUDGET_MANAGEMENT', 'RISK_MANAGEMENT', 'DEFECT_MANAGEMENT', 'RELEASE_MANAGEMENT', 'OKR_MANAGEMENT', 'TEST_MANAGEMENT', 'INTEGRATION_MANAGEMENT', 'SETTINGS', 'AUDIT_LOG', 'APPROVAL_CENTER', 'DAILY_REPORT', 'TRASH');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "system_permissions" (
    "id" TEXT NOT NULL,
    "module" "SystemModule" NOT NULL,
    "action" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_role_permissions" (
    "id" TEXT NOT NULL,
    "system_role_id" TEXT NOT NULL,
    "system_permission_id" TEXT NOT NULL,

    CONSTRAINT "system_role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_system_roles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "system_role_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_system_roles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "system_permissions_module_action_key" ON "system_permissions"("module", "action");

-- CreateIndex
CREATE UNIQUE INDEX "system_roles_name_key" ON "system_roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "system_role_permissions_system_role_id_system_permission_id_key" ON "system_role_permissions"("system_role_id", "system_permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_system_roles_user_id_system_role_id_key" ON "user_system_roles"("user_id", "system_role_id");

-- AddForeignKey
ALTER TABLE "system_role_permissions" ADD CONSTRAINT "system_role_permissions_system_role_id_fkey" FOREIGN KEY ("system_role_id") REFERENCES "system_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_role_permissions" ADD CONSTRAINT "system_role_permissions_system_permission_id_fkey" FOREIGN KEY ("system_permission_id") REFERENCES "system_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_system_roles" ADD CONSTRAINT "user_system_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_system_roles" ADD CONSTRAINT "user_system_roles_system_role_id_fkey" FOREIGN KEY ("system_role_id") REFERENCES "system_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
