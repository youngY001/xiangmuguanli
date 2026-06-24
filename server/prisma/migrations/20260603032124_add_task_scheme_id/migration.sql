-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "scheme_id" TEXT;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_scheme_id_fkey" FOREIGN KEY ("scheme_id") REFERENCES "schemes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
