/*
  Warnings:

  - You are about to drop the column `acceptance_date` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `acceptance_leader_id` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `acceptance_participant_ids` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `acceptance_standard` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `goal` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `helpers` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `implementation_plan` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `owner_id` on the `projects` table. All the data in the column will be lost.
  - You are about to drop the column `remark` on the `projects` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "projects" DROP COLUMN "acceptance_date",
DROP COLUMN "acceptance_leader_id",
DROP COLUMN "acceptance_participant_ids",
DROP COLUMN "acceptance_standard",
DROP COLUMN "goal",
DROP COLUMN "helpers",
DROP COLUMN "implementation_plan",
DROP COLUMN "owner_id",
DROP COLUMN "remark";

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "acceptance_date" TIMESTAMP(3),
ADD COLUMN     "acceptance_leader_id" TEXT,
ADD COLUMN     "acceptance_participant_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "acceptance_standard" TEXT,
ADD COLUMN     "helpers" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "implementation_plan" TEXT,
ADD COLUMN     "task_goal" TEXT,
ADD COLUMN     "task_remark" TEXT;
