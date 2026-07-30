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
  client: string;
  amount: number;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Paid';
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
  status: 'Hadir' | 'Cuti' | 'Dinas Luar' | 'Sakit/Izin' | 'Tidak Hadir';
  shift?: 'Pagi' | 'Siang'; // hanya relevan untuk karyawan harian pada data absensi
  overtimeHours: number;
  dailyRate?: number;   // rate harian, khusus karyawan Harian (Rp/hari kehadiran)
  standbyRate?: number; // rate standby harian, khusus karyawan Harian (Rp/hari standby)
  basicSalary?: number;
  overtimeRate?: number;
}

export interface Employee {
  id: string;
  nik: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  role?: string;
  project?: string;
  basicSalary?: number;
  overtimeRate?: number;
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