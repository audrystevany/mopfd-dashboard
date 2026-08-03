import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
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

  // Begitu app dibuka, coba ambil data Employee ASLI dari backend (Supabase via
  // Prisma). Kalau backend belum jalan / gagal, tetap pakai data contoh (mock)
  // di atas - biar app tetap bisa dipakai buat development tanpa backend.
  useEffect(() => {
    fetch('/api/employees')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const mapped: Employee[] = data.map((e) => ({
          id: e.employeeId,
          nik: e.nik,
          fullName: e.fullName,
          birthDate: e.birthDate,
          phone: e.phone,
          email: e.email || '',
          address: e.address || '',
          emergencyContactPhone: e.emergencyContactPhone || '',
          role: e.role || undefined,
          project: e.project || undefined,
          basicSalary: e.basicSalary ?? undefined,
          overtimeRate: e.overtimeRate ?? undefined,
        }));
        setEmployees(mapped);
      })
      .catch(() => {
        // Backend belum jalan / error - diamkan saja, tetap pakai data contoh.
        console.warn('Gagal ambil data Employee dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);

  // Sama kayak Employee - coba ambil data Manpower asli dari backend dulu,
  // fallback ke data contoh kalau backend belum jalan.
  useEffect(() => {
    fetch('/api/manpower')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const mapped: Manpower[] = data.map((m) => ({
          id: m.employeeId,
          name: m.name,
          role: m.role,
          project: m.project,
          employeeType: m.employeeType || undefined,
          status: m.status,
          shift: m.shift || undefined,
          overtimeHours: m.overtimeHours || 0,
          dailyRate: m.dailyRate || undefined,
          standbyRate: m.standbyRate || undefined,
          basicSalary: m.basicSalary || undefined,
          allowance: m.allowance || undefined,
          overtimeRate: m.overtimeRate || undefined,
        }));
        setManpowerList(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Manpower dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [attendanceHistory, setAttendanceHistory] = useState<DailyAttendance[]>([]);

  // Ambil semua record absensi (flat, 1 baris per tanggal+karyawan) dari
  // backend, terus dikelompokkan ulang jadi { date, records[] } per tanggal -
  // format yang dipakai di seluruh frontend.
  useEffect(() => {
    fetch('/api/attendance')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const grouped = new Map<string, Manpower[]>();
        data.forEach((r) => {
          const record: Manpower = {
            id: r.employeeId,
            name: r.name,
            role: r.role,
            project: r.project,
            employeeType: r.employeeType || undefined,
            status: r.status,
            shift: r.shift || undefined,
            overtimeHours: r.overtimeHours || 0,
          };
          if (!grouped.has(r.date)) grouped.set(r.date, []);
          grouped.get(r.date)!.push(record);
        });
        const mapped: DailyAttendance[] = Array.from(grouped.entries())
          .map(([date, records]) => ({ date, records }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setAttendanceHistory(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Absensi dari backend, pakai data kosong dulu.');
      });
  }, []);
  const [kpiList, setKpiList] = useState<KpiData[]>(mockKpi);

  useEffect(() => {
    fetch('/api/kpi')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        setKpiList(data.map((k) => ({
          id: k.kpiId,
          name: k.name,
          score: k.score,
          trend: k.trend,
        })));
      })
      .catch(() => console.warn('Gagal ambil data KPI dari backend, pakai data contoh dulu.'));
  }, []);
  const [warningLetters, setWarningLetters] = useState<WarningLetter[]>(mockWarningLetters);

  useEffect(() => {
    fetch('/api/warning-letters')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const mapped: WarningLetter[] = data.map((l) => ({
          id: l.letterId,
          manpowerId: l.employeeId,
          manpowerName: l.employeeName,
          project: l.project,
          role: l.role,
          type: l.type,
          dateIssued: l.dateIssued,
          reason: l.reason,
          status: l.status,
          notes: l.notes || undefined,
          authorizedBy: l.authorizedBy,
        }));
        setWarningLetters(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Surat Peringatan dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [insuranceList, setInsuranceList] = useState<InsuranceData[]>(mockInsurance);

  useEffect(() => {
    fetch('/api/insurance')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        setInsuranceList(data.map((i) => ({
          manpowerId: i.employeeId,
          manpowerName: i.employeeName,
          bpjsKetenagakerjaan: i.bpjsKetenagakerjaan,
          bpjsKesehatan: i.bpjsKesehatan,
          lastChecked: i.lastChecked,
        })));
      })
      .catch(() => console.warn('Gagal ambil data Asuransi/BPJS dari backend, pakai data contoh dulu.'));
  }, []);
  const [invoiceList, setInvoiceList] = useState<InvoiceData[]>(mockInvoices);

  useEffect(() => {
    fetch('/api/invoices')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const mapped: InvoiceData[] = data.map((inv) => ({
          id: inv.invoiceId,
          tanggal: inv.tanggal,
          kodeProject: inv.kodeProject,
          rekTujuan: inv.rekTujuan,
          fixCost: inv.fixCost,
          varCost: inv.varCost,
          remark: inv.remark,
          status: inv.status,
        }));
        setInvoiceList(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Invoice dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [salaryHistory, setSalaryHistory] = useState<SalaryHistoryEntry[]>(mockSalaryHistory);
  const [projectHistory, setProjectHistory] = useState<ProjectPlacementEntry[]>(mockProjectHistory);
  const [roleHistory, setRoleHistory] = useState<RoleHistoryEntry[]>(mockRoleHistory);

  useEffect(() => {
    fetch('/api/salary-history')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        setSalaryHistory(data.map((s) => ({
          id: s.entryId,
          manpowerId: s.employeeId,
          amount: s.amount,
          effectiveFrom: s.effectiveFrom,
          effectiveTo: s.effectiveTo || null,
          isActive: s.isActive,
          reason: s.reason || undefined,
          changedBy: s.changedBy,
          changedAt: s.changedAt,
        })));
      })
      .catch(() => console.warn('Gagal ambil data Riwayat Gaji dari backend, pakai data contoh dulu.'));

    fetch('/api/project-placements')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        setProjectHistory(data.map((p) => ({
          id: p.entryId,
          manpowerId: p.employeeId,
          project: p.project,
          dateStart: p.dateStart,
          dateEnd: p.dateEnd || null,
          isActive: p.isActive,
        })));
      })
      .catch(() => console.warn('Gagal ambil data Riwayat Penempatan Proyek dari backend, pakai data contoh dulu.'));

    fetch('/api/role-history')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        setRoleHistory(data.map((r) => ({
          id: r.entryId,
          manpowerId: r.employeeId,
          role: r.role,
          dateStart: r.dateStart,
          dateEnd: r.dateEnd || null,
          isActive: r.isActive,
        })));
      })
      .catch(() => console.warn('Gagal ambil data Riwayat Jabatan dari backend, pakai data contoh dulu.'));
  }, []);
  const [fitToWorkRecords, setFitToWorkRecords] = useState<FitToWorkEntry[]>([]);

  useEffect(() => {
    fetch('/api/fit-to-work')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: any[]) => {
        const mapped: FitToWorkEntry[] = data.map((f) => ({
          id: f.entryId,
          manpowerId: f.employeeId,
          date: f.date,
          items: f.items || {},
          notes: f.notes || '',
          checkedBy: f.checkedBy || '',
          isFit: f.isFit,
        }));
        setFitToWorkRecords(mapped);
      })
      .catch(() => {
        console.warn('Gagal ambil data Fit to Work dari backend, pakai data kosong dulu.');
      });
  }, []);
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