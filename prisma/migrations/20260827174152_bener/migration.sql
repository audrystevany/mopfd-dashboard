/*
  Warnings:

  - You are about to alter the column `overtimeHours` on the `AttendanceRecord` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Integer`.
  - You are about to alter the column `overtimeHours` on the `Manpower` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Integer`.

*/
-- AlterTable
ALTER TABLE "AttendanceRecord" ALTER COLUMN "overtimeHours" SET DEFAULT 0,
ALTER COLUMN "overtimeHours" SET DATA TYPE INTEGER;

-- AlterTable
ALTER TABLE "Manpower" ALTER COLUMN "overtimeHours" SET DEFAULT 0,
ALTER COLUMN "overtimeHours" SET DATA TYPE INTEGER;
