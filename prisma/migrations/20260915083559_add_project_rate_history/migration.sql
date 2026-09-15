/*
  Warnings:

  - You are about to drop the column `allowance` on the `ProjectPlacementEntry` table. All the data in the column will be lost.
  - You are about to drop the column `basicSalary` on the `ProjectPlacementEntry` table. All the data in the column will be lost.
  - You are about to drop the column `dailyRate` on the `ProjectPlacementEntry` table. All the data in the column will be lost.
  - You are about to drop the column `overtimeRate` on the `ProjectPlacementEntry` table. All the data in the column will be lost.
  - You are about to drop the column `standbyRate` on the `ProjectPlacementEntry` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "ProjectPlacementEntry" DROP COLUMN "allowance",
DROP COLUMN "basicSalary",
DROP COLUMN "dailyRate",
DROP COLUMN "overtimeRate",
DROP COLUMN "standbyRate";

-- AlterTable
ALTER TABLE "RateHistoryEntry" ADD COLUMN     "project" TEXT;

-- AlterTable
ALTER TABLE "SalaryHistoryEntry" ADD COLUMN     "project" TEXT;
