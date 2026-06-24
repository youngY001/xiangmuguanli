-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "acceptance_date" TIMESTAMP(3),
ADD COLUMN     "acceptance_leader_id" TEXT,
ADD COLUMN     "acceptance_participant_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "acceptance_standard" TEXT,
ADD COLUMN     "goal" TEXT,
ADD COLUMN     "helpers" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "implementation_plan" TEXT,
ADD COLUMN     "owner_id" TEXT,
ADD COLUMN     "remark" TEXT;
