-- CreateTable
CREATE TABLE "Sanction" (
    "id" TEXT NOT NULL,
    "sanctionId" TEXT NOT NULL,
    "employeeId" TEXT,
    "name" TEXT NOT NULL,
    "nik" TEXT,
    "project" TEXT NOT NULL,
    "position" TEXT,
    "date" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "chronology" TEXT NOT NULL,
    "adminSanction" TEXT NOT NULL,
    "fine" DOUBLE PRECISION,
    "division" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Aktif',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sanction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SanctionAttachment" (
    "id" TEXT NOT NULL,
    "sanctionId" TEXT NOT NULL,
    "dataUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SanctionAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Sanction_sanctionId_key" ON "Sanction"("sanctionId");

-- CreateIndex
CREATE INDEX "Sanction_date_idx" ON "Sanction"("date");

-- CreateIndex
CREATE INDEX "SanctionAttachment_sanctionId_idx" ON "SanctionAttachment"("sanctionId");
