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
  status: string;
  count: number;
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
  status: 'Hadir' | 'Cuti' | 'Dinas Luar' | 'Sakit/Izin';
  overtimeHours: number;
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
  role: string;
  project: string;
  basicSalary?: number;
  overtimeRate?: number;
}

export interface WarningLetter {
  id: string;
  manpowerId: string;
  manpowerName: string;
  project: string;
  role: string;
  type: 'SP 1' | 'SP 2' | 'SP 3';
  dateIssued: string;
  reason: string;
  status: 'Aktif' | 'Selesai' | 'Batal';
  notes?: string;
  authorizedBy: string;
}

