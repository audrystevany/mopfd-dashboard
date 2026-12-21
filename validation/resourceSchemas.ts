import { z } from "zod";
import {
  str, reqStr, optStr, dateStr, optDateOrEmpty, isoDateTime, money, optMoney, count, optEmailOrEmpty,
  employeeId, idParam,
} from "./common";

// ============================================================================
// Schema validasi semua endpoint data. Aturan umum:
//   - .strict(): field yang tidak dikenal DITOLAK (400), bukan diam-diam dibuang.
//   - create = field wajib harus ada; update = semua opsional (partial).
//   - Uang/rate tidak boleh negatif; tanggal harus YYYY-MM-DD yang valid;
//     semua teks dibatasi panjangnya.
// Field yang dikirim frontend dicocokkan dengan pemanggilan api.post/put di
// src/components - kalau menambah field baru di form, tambahkan juga di sini.
// ============================================================================

const employeeType = z.enum(["Harian", "Bulanan"]).nullable().optional();
const projectName = reqStr(200);

function pair<T extends z.ZodRawShape>(shape: T) {
  const create = z.object(shape).strict();
  const update = create.partial().strict();
  return { create, update };
}

// ---------------------------------------------------------------------------
export const employee = pair({
  employeeId: employeeId.optional(),
  nik: z.string().trim().min(1, "NIK wajib diisi").max(32).regex(/^[0-9A-Za-z.\-]+$/, "NIK hanya boleh angka/huruf"),
  fullName: reqStr(150),
  birthDate: dateStr,
  phone: z.string().trim().min(1, "Nomor HP wajib diisi").max(30).regex(/^[0-9+()\-\s.]+$/, "format nomor HP tidak valid"),
  email: optEmailOrEmpty,
  address: optStr(500),
  emergencyContactPhone: z.string().trim().max(30).regex(/^[0-9+()\-\s.]*$/, "format nomor tidak valid").nullable().optional(),
  role: optStr(100),
  project: optStr(200),
  employeeType,
  basicSalary: optMoney,
  dailyRate: optMoney,
  standbyRate: optMoney,
  overtimeRate: optMoney,
  allowance: optMoney,
});

// Import Excel: tiap baris divalidasi lagi satu per satu di controller
// (supaya baris yang salah dilaporkan, bukan menggagalkan semuanya).
export const bulkRows = z
  .object({ rows: z.array(z.record(z.string().max(100), z.unknown())).min(1, "tidak ada baris").max(5000, "maksimal 5000 baris per impor") })
  .strict();

// ---------------------------------------------------------------------------
export const manpower = pair({
  employeeId,
  name: reqStr(150),
  role: reqStr(100),
  project: projectName,
  employeeType,
  status: str(30).optional(),
  shift: optStr(30),
  overtimeHours: count(1000).optional(),
  dailyRate: money.optional(),
  standbyRate: money.optional(),
  basicSalary: money.optional(),
  allowance: money.optional(),
  overtimeRate: money.optional(),
});

// ---------------------------------------------------------------------------
const attendanceRecord = z
  .object({
    date: dateStr,
    employeeId,
    name: reqStr(150),
    role: str(100),
    project: projectName,
    employeeType,
    status: reqStr(30),
    shift: optStr(30),
    overtimeHours: count(1000).optional(),
    allowanceGiven: z.boolean().optional(),
    dailyRate: optMoney,
    standbyRate: optMoney,
    overtimeRate: optMoney,
  })
  .strict();
export const attendance = {
  create: attendanceRecord,
  bulk: z.object({ records: z.array(attendanceRecord).min(1).max(2000) }).strict(),
  logsQuery: z.object({ date: dateStr.optional(), project: str(200).optional() }).strict(),
  deleteParams: z.object({ date: dateStr, employeeId, project: projectName }).strict(),
};

// ---------------------------------------------------------------------------
export const warningLetter = pair({
  letterId: reqStr(150),
  employeeId,
  employeeName: reqStr(150),
  project: projectName,
  role: str(100),
  type: reqStr(30),
  dateIssued: dateStr,
  reason: reqStr(2000),
  status: str(30).optional(),
  notes: optStr(2000),
  authorizedBy: reqStr(150),
});

// ---------------------------------------------------------------------------
export const sanction = pair({
  sanctionId: reqStr(150),
  employeeId: employeeId.nullable().optional(),
  name: reqStr(150),
  nik: optStr(32),
  project: projectName,
  position: optStr(100),
  date: dateStr,
  category: reqStr(100),
  chronology: reqStr(5000),
  adminSanction: reqStr(100),
  fine: optMoney,
  division: optStr(50),
  status: str(30).optional(),
  // Isi & ukuran foto dicek lagi di controller (validLampiran).
  attachments: z.array(z.string().max(3_000_000)).max(10).nullable().optional(),
});

// ---------------------------------------------------------------------------
export const invoice = pair({
  invoiceId: reqStr(100),
  tanggal: dateStr,
  kodeProject: reqStr(200),
  rekTujuan: str(200),
  fixCost: money.optional(),
  varCost: money.optional(),
  remark: str(1000),
  status: str(30).optional(),
  subtotalPayroll: optMoney,
  managementFee: optMoney,
  grandTotalInvoice: optMoney,
  budget: optMoney,
  realisasi: optMoney,
  // Selisih budget memang boleh negatif (realisasi melebihi budget).
  selisihBudget: z.number().finite().min(-100_000_000_000).max(100_000_000_000).nullable().optional(),
});

// ---------------------------------------------------------------------------
export const paklaring = pair({
  suratId: reqStr(100),
  nomorSurat: reqStr(100),
  nama: reqStr(150),
  nik: reqStr(32),
  jabatan: reqStr(100),
  tanggal: dateStr,
  gelar: z.enum(["Mr", "Ms", "Mrs"]).optional(),
  namaPT: reqStr(200),
  kota: reqStr(100),
  tanggalMulai: dateStr,
  tanggalSelesai: dateStr,
  namaTTD: reqStr(150),
  jabatanTTD: reqStr(100),
});

// ---------------------------------------------------------------------------
export const fitToWork = pair({
  entryId: reqStr(150),
  employeeId,
  date: dateStr,
  items: z.record(z.string().max(100), z.boolean()).refine((v) => Object.keys(v).length <= 100, "terlalu banyak item"),
  notes: str(2000),
  checkedBy: reqStr(150),
  isFit: z.boolean(),
});

// ---------------------------------------------------------------------------
export const roleHistory = pair({
  entryId: reqStr(150),
  employeeId,
  role: reqStr(100),
  dateStart: dateStr,
  dateEnd: optDateOrEmpty,
  isActive: z.boolean().optional(),
});

export const projectPlacement = pair({
  entryId: reqStr(150),
  employeeId,
  project: projectName,
  dateStart: dateStr,
  dateEnd: optDateOrEmpty,
  isActive: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
const periodFields = {
  entryId: reqStr(150),
  employeeId,
  standbyRate: money.optional(),
  overtimeRate: money.optional(),
  allowance: money.optional(),
  project: optStr(200),
  position: optStr(100),
  effectiveFrom: dateStr,
  effectiveTo: optDateOrEmpty,
  isActive: z.boolean().optional(),
  changedBy: reqStr(150),
  changedAt: isoDateTime,
};
export const salaryHistory = pair({ ...periodFields, amount: money, reason: optStr(500) });
export const rateHistory = pair({ ...periodFields, dailyRate: money.optional() });

// ---------------------------------------------------------------------------
export const kpi = pair({
  kpiId: reqStr(150),
  name: reqStr(150),
  score: z.number().finite().min(0).max(1_000_000),
  trend: z.enum(["up", "down", "flat"]),
});

export const insurance = pair({
  employeeId,
  employeeName: reqStr(150),
  bpjsKetenagakerjaan: reqStr(30),
  bpjsKesehatan: reqStr(30),
  lastChecked: dateStr,
});

export const recruitment = pair({
  reqId: reqStr(100),
  project: projectName,
  role: reqStr(100),
  target: count(100_000),
  fulfilled: count(100_000).optional(),
  status: reqStr(30),
  priority: reqStr(30),
  requestedDate: dateStr,
});

export const certification = pair({
  certId: reqStr(150),
  employeeId,
  employeeName: reqStr(150),
  jenis: reqStr(150),
  nomorSertifikat: optStr(100),
  tanggalTerbit: optDateOrEmpty,
  masaBerlaku: dateStr,
  catatan: optStr(1000),
});

// ---------------------------------------------------------------------------
const qtyLike = z.union([z.number().finite().min(0).max(1_000_000_000), z.string().trim().max(30).regex(/^[0-9.,\s]*$/, "harus angka")]);
export const quotation = pair({
  quotationId: reqStr(100),
  quotationNo: reqStr(100),
  companyName: reqStr(200),
  companyAddress: str(500),
  projectName: reqStr(200),
  tanggal: dateStr,
  attention: optStr(150),
  email: optEmailOrEmpty,
  telephone: optStr(30),
  currency: str(10).optional(),
  validity: str(50).optional(),
  salesName: optStr(150),
  sectionATitle: str(100).optional(),
  items: z
    .array(z.object({ description: str(1000), qty: qtyLike, unit: str(30), unitPrice: qtyLike }).strict())
    .max(200),
  caraPembayaran: optStr(2000),
  jamKerja: optStr(500),
  jamLembur: optStr(500),
  exclude: optStr(2000),
  signName: optStr(150),
  signCompany: optStr(200),
  signPhone: optStr(30),
});

// ---------------------------------------------------------------------------
export const projectMeta = {
  upsert: z
    .object({
      projectName,
      manager: optStr(150),
      divisi: optStr(50),
      status: z.enum(["Belum Mulai", "Sedang Berjalan", "Selesai"]).optional(),
      dateStart: optDateOrEmpty,
      dateEnd: optDateOrEmpty,
      budget: optMoney,
    })
    .strict(),
  nameParam: z.object({ name: projectName }).strict(),
};

export const referenceList = {
  create: z.object({ type: z.enum(["role", "project"]), value: reqStr(200) }).strict(),
  deleteParams: z.object({ type: z.enum(["role", "project"]), value: reqStr(200) }).strict(),
};

export { idParam };
