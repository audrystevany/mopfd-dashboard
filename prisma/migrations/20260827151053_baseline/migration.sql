-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "employeeId" TEXT,
    "passwordHash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'Manpower / Staff',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Manpower" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "employeeType" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Hadir',
    "shift" TEXT,
    "overtimeHours" INTEGER NOT NULL DEFAULT 0,
    "dailyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "standbyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "basicSalary" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "allowance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtimeRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Manpower_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "birthDate" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "emergencyContactPhone" TEXT,
    "role" TEXT,
    "project" TEXT,
    "employeeType" TEXT,
    "basicSalary" DOUBLE PRECISION,
    "dailyRate" DOUBLE PRECISION,
    "standbyRate" DOUBLE PRECISION,
    "overtimeRate" DOUBLE PRECISION,
    "allowance" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceRecord" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "employeeType" TEXT,
    "status" TEXT NOT NULL,
    "shift" TEXT,
    "overtimeHours" INTEGER NOT NULL DEFAULT 0,
    "allowanceGiven" BOOLEAN NOT NULL DEFAULT false,
    "dailyRate" DOUBLE PRECISION,
    "standbyRate" DOUBLE PRECISION,
    "overtimeRate" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WarningLetter" (
    "id" TEXT NOT NULL,
    "letterId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "dateIssued" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Aktif',
    "notes" TEXT,
    "authorizedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WarningLetter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "tanggal" TEXT NOT NULL,
    "kodeProject" TEXT NOT NULL,
    "rekTujuan" TEXT NOT NULL,
    "fixCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "varCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remark" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "subtotalPayroll" DOUBLE PRECISION,
    "managementFee" DOUBLE PRECISION,
    "grandTotalInvoice" DOUBLE PRECISION,
    "budget" DOUBLE PRECISION,
    "realisasi" DOUBLE PRECISION,
    "selisihBudget" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paklaring" (
    "id" TEXT NOT NULL,
    "suratId" TEXT NOT NULL,
    "nomorSurat" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "nik" TEXT NOT NULL,
    "jabatan" TEXT NOT NULL,
    "tanggal" TEXT NOT NULL,
    "gelar" TEXT NOT NULL DEFAULT 'Mr',
    "namaPT" TEXT NOT NULL,
    "kota" TEXT NOT NULL,
    "tanggalMulai" TEXT NOT NULL,
    "tanggalSelesai" TEXT NOT NULL,
    "namaTTD" TEXT NOT NULL,
    "jabatanTTD" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Paklaring_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FitToWorkEntry" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "notes" TEXT NOT NULL,
    "checkedBy" TEXT NOT NULL,
    "isFit" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FitToWorkEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleHistoryEntry" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "dateStart" TEXT NOT NULL,
    "dateEnd" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoleHistoryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectPlacementEntry" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "dateStart" TEXT NOT NULL,
    "dateEnd" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectPlacementEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryHistoryEntry" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "standbyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtimeRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "allowance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "effectiveFrom" TEXT NOT NULL,
    "effectiveTo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    "changedBy" TEXT NOT NULL,
    "changedAt" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryHistoryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KpiData" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "trend" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KpiData_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsuranceData" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "bpjsKetenagakerjaan" TEXT NOT NULL,
    "bpjsKesehatan" TEXT NOT NULL,
    "lastChecked" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InsuranceData_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectRecruitment" (
    "id" TEXT NOT NULL,
    "reqId" TEXT NOT NULL,
    "project" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "fulfilled" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "requestedDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectRecruitment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateHistoryEntry" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "dailyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "standbyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtimeRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "allowance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "effectiveFrom" TEXT NOT NULL,
    "effectiveTo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "changedBy" TEXT NOT NULL,
    "changedAt" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateHistoryEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectMeta" (
    "id" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "manager" TEXT,
    "divisi" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Belum Mulai',
    "dateStart" TEXT,
    "dateEnd" TEXT,
    "budget" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectMeta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceList" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferenceList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quotation" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "quotationNo" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "companyAddress" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "tanggal" TEXT NOT NULL,
    "attention" TEXT,
    "email" TEXT,
    "telephone" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'IDR',
    "validity" TEXT NOT NULL DEFAULT '30 Days',
    "salesName" TEXT,
    "sectionATitle" TEXT NOT NULL DEFAULT 'Mandays',
    "items" JSONB NOT NULL,
    "caraPembayaran" TEXT,
    "jamKerja" TEXT,
    "jamLembur" TEXT,
    "exclude" TEXT,
    "signName" TEXT,
    "signCompany" TEXT,
    "signPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerificationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RbacSetting" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "access" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RbacSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certification" (
    "id" TEXT NOT NULL,
    "certId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "jenis" TEXT NOT NULL,
    "nomorSertifikat" TEXT,
    "tanggalTerbit" TEXT,
    "masaBerlaku" TEXT NOT NULL,
    "catatan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Certification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Manpower_employeeId_key" ON "Manpower"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeId_key" ON "Employee"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_nik_key" ON "Employee"("nik");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceRecord_date_employeeId_project_key" ON "AttendanceRecord"("date", "employeeId", "project");

-- CreateIndex
CREATE UNIQUE INDEX "WarningLetter_letterId_key" ON "WarningLetter"("letterId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceId_key" ON "Invoice"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Paklaring_suratId_key" ON "Paklaring"("suratId");

-- CreateIndex
CREATE UNIQUE INDEX "FitToWorkEntry_entryId_key" ON "FitToWorkEntry"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "RoleHistoryEntry_entryId_key" ON "RoleHistoryEntry"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectPlacementEntry_entryId_key" ON "ProjectPlacementEntry"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryHistoryEntry_entryId_key" ON "SalaryHistoryEntry"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "KpiData_kpiId_key" ON "KpiData"("kpiId");

-- CreateIndex
CREATE UNIQUE INDEX "InsuranceData_employeeId_key" ON "InsuranceData"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectRecruitment_reqId_key" ON "ProjectRecruitment"("reqId");

-- CreateIndex
CREATE UNIQUE INDEX "RateHistoryEntry_entryId_key" ON "RateHistoryEntry"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMeta_projectName_key" ON "ProjectMeta"("projectName");

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceList_type_value_key" ON "ReferenceList"("type", "value");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_quotationId_key" ON "Quotation"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "EmailVerificationToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "RbacSetting_role_key" ON "RbacSetting"("role");

-- CreateIndex
CREATE UNIQUE INDEX "Certification_certId_key" ON "Certification"("certId");
