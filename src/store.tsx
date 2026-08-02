import React, { createContext, useContext, useState, ReactNode } from 'react';
import { Manpower, Employee, KpiData, WarningLetter, InsuranceData, InvoiceData, SalaryHistoryEntry, ProjectPlacementEntry, RoleHistoryEntry, FitToWorkEntry } from './types';
import { mockManpower, mockKpi, mockInsurance, mockInvoices } from './data';

export type DailyAttendance = {
  date: string;
  records: Manpower[];
};

export const mockWarningLetters: WarningLetter[] = [
  {
    id: 'SP-042/HRD-OP/VI/2026',
    manpowerId: 'MP-001',
    manpowerName: 'Ahmad Subarjo',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    type: 'SP 1',
    dateIssued: '2026-06-15',
    reason: 'Terlambat memasuki lokasi proyek tanpa pemberitahuan tertulis sebanyak 3 kali berturut-turut.',
    status: 'Aktif',
    notes: 'Karyawan diwajibkan memperbaiki absensi dan melaporkan diri ke koordinator site.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  },
  {
    id: 'SP-039/HRD-OP/V/2026',
    manpowerId: 'MP-006',
    manpowerName: 'Farhan Azis',
    project: 'Project Site Beta',
    role: 'Teknisi Lapangan',
    type: 'SP 2',
    dateIssued: '2026-05-20',
    reason: 'Meninggalkan shift malam (mangkir) tanpa pendelegasian atau izin resmi dari supervisor site.',
    status: 'Aktif',
    notes: 'Peringatan keras kedua. Pengulangan pelanggaran berikutnya akan berakibat pada SP 3 / Pemutusan hubungan kerja.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  },
  {
    id: 'SP-022/HRD-OP/XII/2025',
    manpowerId: 'MP-002',
    manpowerName: 'Bambang Tri',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    type: 'SP 1',
    dateIssued: '2025-12-10',
    reason: 'Pelanggaran ringan kepatuhan K3 (tidak menggunakan pelindung kepala / helm safety di area aktif).',
    status: 'Selesai',
    notes: 'Karyawan telah diberi pengarahan safety. Masa aktif peringatan (6 bulan) telah berakhir.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  }
];

const mockEmployees: Employee[] = [
  {
    id: "EMP-001",
    nik: "3174012345678901",
    fullName: "Ahmad Subarjo",
    birthDate: "1998-01-10",
    phone: "08123456789",
    email: "ahmad@gmail.com",

    role: "Teknisi Lapangan",
    project: "Project Site Alpha",

    basicSalary: 5000000,
    overtimeRate: 30000,
  },
  {
    id: "EMP-002",
    nik: "3174012345678902",
    fullName: "Bambang Tri",
    birthDate: "1997-05-12",
    phone: "081298765432",
    email: "bambang@gmail.com",

    role: "Supervisor",
    project: "Project Site Beta",

    basicSalary: 6500000,
    overtimeRate: 35000,
  },
];

// Riwayat Gaji genesis: 1 record aktif per manpower yang sudah punya basicSalary,
// jadi Riwayat Gaji tidak kosong dari awal untuk data yang sudah ada.
const mockSalaryHistory: SalaryHistoryEntry[] = mockManpower
  .filter((m) => !!m.basicSalary)
  .map((m) => ({
    id: `SAL-${m.id}-001`,
    manpowerId: m.id,
    amount: m.basicSalary as number,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    isActive: true,
    reason: 'Data gaji awal (migrasi sistem)',
    changedBy: 'System',
    changedAt: '2026-01-01T00:00:00.000Z',
  }));

// Riwayat Penempatan Proyek genesis: 1 record aktif per manpower untuk proyek mereka saat ini.
const mockProjectHistory: ProjectPlacementEntry[] = mockManpower.map((m) => ({
  id: `PLC-${m.id}-001`,
  manpowerId: m.id,
  project: m.project,
  dateStart: '2026-01-01',
  dateEnd: null,
  isActive: true,
}));

// Riwayat Jabatan genesis: 1 record aktif per manpower untuk role mereka saat ini.
const mockRoleHistory: RoleHistoryEntry[] = mockManpower.map((m) => ({
  id: `ROL-${m.id}-001`,
  manpowerId: m.id,
  role: m.role,
  dateStart: '2026-01-01',
  dateEnd: null,
  isActive: true,
}));

interface AppContextType {
  manpowerList: Manpower[];
  setManpowerList: React.Dispatch<React.SetStateAction<Manpower[]>>;
  employees: Employee[];
  setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>;
  attendanceHistory: DailyAttendance[];
  setAttendanceHistory: React.Dispatch<React.SetStateAction<DailyAttendance[]>>;
  kpiList: KpiData[];
  setKpiList: React.Dispatch<React.SetStateAction<KpiData[]>>;
  warningLetters: WarningLetter[];
  setWarningLetters: React.Dispatch<React.SetStateAction<WarningLetter[]>>;
  insuranceList: InsuranceData[];
  setInsuranceList: React.Dispatch<React.SetStateAction<InsuranceData[]>>;
  invoiceList: InvoiceData[];
  setInvoiceList: React.Dispatch<React.SetStateAction<InvoiceData[]>>;
  salaryHistory: SalaryHistoryEntry[];
  setSalaryHistory: React.Dispatch<React.SetStateAction<SalaryHistoryEntry[]>>;
  projectHistory: ProjectPlacementEntry[];
  setProjectHistory: React.Dispatch<React.SetStateAction<ProjectPlacementEntry[]>>;
  roleHistory: RoleHistoryEntry[];
  setRoleHistory: React.Dispatch<React.SetStateAction<RoleHistoryEntry[]>>;
  fitToWorkRecords: FitToWorkEntry[];
  setFitToWorkRecords: React.Dispatch<React.SetStateAction<FitToWorkEntry[]>>;
  // Daftar referensi Role/Jabatan & Proyek yang bisa dipilih di seluruh app (Assign
  // Gaji, Tambah Karyawan, dll) - dikelola terpusat lewat "Kelola Role & Project"
  // di halaman Project (Operations).
  availableRoles: string[];
  setAvailableRoles: React.Dispatch<React.SetStateAction<string[]>>;
  availableProjects: string[];
  setAvailableProjects: React.Dispatch<React.SetStateAction<string[]>>;
  // Target budget per proyek (dipakai di Finance Project & Dashboard Eksekutif -
  // satu sumber data, jadi kedua tempat itu selalu konsisten angkanya).
  projectBudgets: Record<string, number>;
  setProjectBudgets: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  // Metadata per proyek: Project Manager, Divisi, & Status (Belum Mulai/Sedang
  // Berjalan/Selesai) - diisi dari halaman Project (Operations).
  projectMeta: Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai' }>;
  setProjectMeta: React.Dispatch<React.SetStateAction<Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai' }>>>;
  // Trigger buat buka modal Detail Karyawan dari mana aja (isi id ATAU nama
  // karyawan) - modalnya sendiri dirender sekali di App.tsx, jadi bisa dipanggil
  // dari widget manapun cukup dengan setEmployeeDetailTarget(nama/id).
  employeeDetailTarget: string | null;
  setEmployeeDetailTarget: React.Dispatch<React.SetStateAction<string | null>>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>(mockEmployees);
  const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);
  const [attendanceHistory, setAttendanceHistory] = useState<DailyAttendance[]>([]);
  const [kpiList, setKpiList] = useState<KpiData[]>(mockKpi);
  const [warningLetters, setWarningLetters] = useState<WarningLetter[]>(mockWarningLetters);
  const [insuranceList, setInsuranceList] = useState<InsuranceData[]>(mockInsurance);
  const [invoiceList, setInvoiceList] = useState<InvoiceData[]>(mockInvoices);
  const [salaryHistory, setSalaryHistory] = useState<SalaryHistoryEntry[]>(mockSalaryHistory);
  const [projectHistory, setProjectHistory] = useState<ProjectPlacementEntry[]>(mockProjectHistory);
  const [roleHistory, setRoleHistory] = useState<RoleHistoryEntry[]>(mockRoleHistory);
  const [fitToWorkRecords, setFitToWorkRecords] = useState<FitToWorkEntry[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([
    "Teknisi Lapangan", "Supervisor", "Admin Proyek", "Safety Officer"
  ]);
  const [availableProjects, setAvailableProjects] = useState<string[]>([
    "Project Site Alpha", "Project Site Beta", "Project Site Delta", "HQ Operations"
  ]);
  const [projectBudgets, setProjectBudgets] = useState<Record<string, number>>({});
  const [projectMeta, setProjectMeta] = useState<Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai' }>>({});
  const [employeeDetailTarget, setEmployeeDetailTarget] = useState<string | null>(null);

  return (
    <AppContext.Provider value={{ 
      employees,
      setEmployees,
      manpowerList, 
      setManpowerList, 
      attendanceHistory, 
      setAttendanceHistory, 
      kpiList, 
      setKpiList,
      warningLetters,
      setWarningLetters,
      insuranceList,
      setInsuranceList,
      invoiceList,
      setInvoiceList,
      salaryHistory,
      setSalaryHistory,
      projectHistory,
      setProjectHistory,
      roleHistory,
      setRoleHistory,
      fitToWorkRecords,
      setFitToWorkRecords,
      availableRoles,
      setAvailableRoles,
      availableProjects,
      setAvailableProjects,
      projectBudgets,
      setProjectBudgets,
      projectMeta,
      setProjectMeta,
      employeeDetailTarget,
      setEmployeeDetailTarget
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}