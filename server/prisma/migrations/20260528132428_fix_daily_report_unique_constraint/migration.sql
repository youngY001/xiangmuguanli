/*
  Warnings:

  - A unique constraint covering the columns `[user_id,report_date]` on the table `daily_reports` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "daily_reports_user_id_report_date_deleted_at_key";

-- CreateIndex
CREATE UNIQUE INDEX "daily_reports_user_id_report_date_key" ON "daily_reports"("user_id", "report_date");
