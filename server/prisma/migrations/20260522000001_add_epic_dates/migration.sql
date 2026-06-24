-- AlterTable: add start_date and end_date to epics
ALTER TABLE "epics" ADD COLUMN "start_date" TIMESTAMP(3);
ALTER TABLE "epics" ADD COLUMN "end_date" TIMESTAMP(3);