export type Role = 'Super Admin' | 'C-Level / Direksi' | 'HR & Payroll Mgr' | 'Project Manager' | 'Manpower / Staff';

export interface AbsensiData {
  status: string;
  count: number;
}

export interface KpiData {
  id: string;
  name: string;
  score: number;
  trend: 'up' | 'down' | 'flat';
}

export interface SalaryData {
  month: string;
  budget: number;
  actual: number;
}

export interface InsuranceData {
  manpowerId: string;
  manpowerName: string;
  bpjsKetenagakerjaan: 'Aktif' | 'Masa Tenggang' | 'Tidak Aktif';
  bpjsKesehatan: 'Aktif' | 'Masa Tenggang' | 'Tidak Aktif';
  lastChecked: string;
}

export interface InvoiceData {
  id: string;
  tanggal: string;       // YYYY-MM-DD
  kodeProject: string;
  rekTujuan: string;
  fixCost: number;
  varCost: number;
  remark: string;
  status: 'Sudah Terbayar' | 'Belum Terbayar';
}

export interface RecruitmentData {
  role: string;
  target: number;
  fulfilled: number;
}

export interface Manpower {
  id: string;
  name: string;
  role: string;
  project: string;
  employeeType?: 'Harian' | 'Bulanan'; // jenis karyawan: harian (part-time) atau bulanan
  status: 'Hadir' | 'Standby' | 'Cuti' | 'Dinas Luar' | 'Sakit/Izin' | 'Tidak Hadir';
  shift?: 'Pagi' | 'Siang' | 'Pagi & Siang'; // hanya relevan untuk karyawan harian pada data absensi
  overtimeHours: number;
  dailyRate?: number;   // rate harian, khusus karyawan Harian (Rp/hari kehadiran)
  standbyRate?: number; // rate standby harian, khusus karyawan Harian (Rp/hari standby)
  basicSalary?: number;
  allowance?: number;   // tunjangan (Rp/bulan)
  overtimeRate?: number;
}

export interface Employee {
  id: string;
  nik: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address?: string;              // alamat domisili
  emergencyContactPhone?: string; // nomor kontak darurat (beda dari nomor HP karyawan sendiri)
  role?: string;
  project?: string;
  basicSalary?: number;
  overtimeRate?: number;
}

export interface FitToWorkEntry {
  id: string;
  manpowerId: string;
  date: string;
  items: Record<string, boolean>; // key kriteria -> true kalau dicentang (artinya kriteria ini ADA/bermasalah)
  notes: string;
  checkedBy: string;
  isFit: boolean; // true hanya kalau TIDAK ADA satupun kriteria yang dicentang
}

export interface RoleHistoryEntry {
  id: string;
  manpowerId: string;
  role: string;
  dateStart: string;       // tanggal mulai menjabat role ini
  dateEnd: string | null;  // tanggal berakhir menjabat role ini (null = masih aktif)
  isActive: boolean;
}

export interface ProjectPlacementEntry {
  id: string;
  manpowerId: string;
  project: string;
  dateStart: string;        // tanggal mulai ditempatkan di proyek ini
  dateEnd: string | null;   // tanggal terakhir kerja di proyek ini (null = masih aktif)
  isActive: boolean;
}

export interface SalaryHistoryEntry {
  id: string;
  manpowerId: string;
  amount: number;
  effectiveFrom: string;       // YYYY-MM-DD
  effectiveTo: string | null;  // YYYY-MM-DD, null kalau masih aktif
  isActive: boolean;
  reason?: string;
  changedBy: string;           // role/user yang melakukan perubahan
  changedAt: string;           // ISO datetime - waktu perubahan tercatat
}

export interface WarningLetter {
  id: string;
  manpowerId: string;
  manpowerName: string;
  project: string;
  role: string;
  type: 'SP 1' | 'SP 2' | 'SP 3' | 'Blacklist';
  dateIssued: string;
  reason: string;
  status: 'Aktif' | 'Selesai' | 'Batal';
  notes?: string;
  authorizedBy: string;
}