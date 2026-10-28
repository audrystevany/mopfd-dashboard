-- AlterTable
ALTER TABLE "SalaryHistoryEntry" ADD COLUMN     "position" TEXT;

-- AlterTable
ALTER TABLE "RateHistoryEntry" ADD COLUMN     "position" TEXT;

-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN     "updatedBy" TEXT;

-- CreateTable
CREATE TABLE "AttendanceLog" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "changes" TEXT NOT NULL,
    "changedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AttendanceLog_date_project_idx" ON "AttendanceLog"("date", "project");
