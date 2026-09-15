-- AlterTable
ALTER TABLE "ProjectPlacementEntry" ADD COLUMN     "allowance" DOUBLE PRECISION,
ADD COLUMN     "basicSalary" DOUBLE PRECISION,
ADD COLUMN     "dailyRate" DOUBLE PRECISION,
ADD COLUMN     "overtimeRate" DOUBLE PRECISION,
ADD COLUMN     "standbyRate" DOUBLE PRECISION;
