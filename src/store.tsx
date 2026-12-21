import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Manpower, Employee, KpiData, WarningLetter, InsuranceData, InvoiceData, SalaryHistoryEntry, RateHistoryEntry, ProjectPlacementEntry, RoleHistoryEntry, FitToWorkEntry, Sanction } from './types';
import { mockManpower, mockKpi, mockInsurance, mockInvoices } from './data';
import { useSocket } from './context/SocketContext';
import { api } from './lib/api';

// 403 = peran ini memang nggak berhak melihat data itu -> kosongkan (jangan
// biarkan data contoh/mock tampil seolah-olah data asli).
const isForbidden = (err: unknown) => /\(403\)/.test(String((err as any)?.message || ''));
import { useToast } from './context/ToastContext';

export type DailyAttendance = {
  date: string;
  records: Manpower[];
};

export const mockWarningLetters: WarningLetter[] = [];

const mockEmployees: Employee[] = [];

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
  sanctions: Sanction[];
  setSanctions: React.Dispatch<React.SetStateAction<Sanction[]>>;
  insuranceList: InsuranceData[];
  setInsuranceList: React.Dispatch<React.SetStateAction<InsuranceData[]>>;
  invoiceList: InvoiceData[];
  setInvoiceList: React.Dispatch<React.SetStateAction<InvoiceData[]>>;
  salaryHistory: SalaryHistoryEntry[];
  setSalaryHistory: React.Dispatch<React.SetStateAction<SalaryHistoryEntry[]>>;
  rateHistory: RateHistoryEntry[];
  setRateHistory: React.Dispatch<React.SetStateAction<RateHistoryEntry[]>>;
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
  // Metadata per proyek: Project Manager, Divisi, Status, & periode
  // berlangsungnya proyek - diisi dari halaman Project (Operations).
  projectMeta: Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai'; dateStart: string; dateEnd: string }>;
  setProjectMeta: React.Dispatch<React.SetStateAction<Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai'; dateStart: string; dateEnd: string }>>>;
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
  // Dijalankan ulang tiap koneksi realtime tersambung (termasuk nyambung
  // ULANG setelah putus) - jadi kalau sempat ada perubahan yang kelewat waktu
  // koneksi mati, datanya langsung disamakan lagi tanpa perlu refresh manual.
  const { socket: socketRef, connected: socketConnected } = useSocket();

  useEffect(() => {
    api.get('/api/employees')
      .then((data) => data)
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
          employeeType: e.employeeType || undefined,
          basicSalary: e.basicSalary ?? undefined,
          dailyRate: e.dailyRate ?? undefined,
          standbyRate: e.standbyRate ?? undefined,
          overtimeRate: e.overtimeRate ?? undefined,
          allowance: e.allowance ?? undefined,
        }));
        setEmployees(mapped);
      })
      .catch((err) => { if (isForbidden(err)) setEmployees([]); throw err; })
      .catch(() => {
        // Backend belum jalan / error - diamkan saja, tetap pakai data contoh.
        console.warn('Gagal ambil data Employee dari backend, pakai data contoh (mock) dulu.');
      });
  }, [socketConnected]);
  const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);

  // Sama kayak Employee - coba ambil data Manpower asli dari backend dulu,
  // fallback ke data contoh kalau backend belum jalan.
  useEffect(() => {
    api.get('/api/manpower')
      .then((data) => data)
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
      .catch((err) => { if (isForbidden(err)) setManpowerList([]); throw err; })
      .catch(() => {
        console.warn('Gagal ambil data Manpower dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [attendanceHistory, setAttendanceHistory] = useState<DailyAttendance[]>([]);

  // Ambil semua record absensi (flat, 1 baris per tanggal+karyawan) dari
  // backend, terus dikelompokkan ulang jadi { date, records[] } per tanggal -
  // format yang dipakai di seluruh frontend.
  useEffect(() => {
    api.get('/api/attendance')
      .then((data) => data)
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
            allowanceGiven: !!r.allowanceGiven,
            dailyRate: r.dailyRate ?? undefined,
            standbyRate: r.standbyRate ?? undefined,
            overtimeRate: r.overtimeRate ?? undefined,
            updatedBy: r.updatedBy || undefined,
            updatedAt: r.updatedAt || undefined,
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
    api.get('/api/kpi')
      .then((data) => data)
      .then((data: any[]) => {
        setKpiList(data.map((k) => ({
          id: k.kpiId,
          name: k.name,
          score: k.score,
          trend: k.trend,
        })));
      })
      .catch((err) => { if (isForbidden(err)) setKpiList([]); throw err; })
      .catch(() => console.warn('Gagal ambil data KPI dari backend, pakai data contoh dulu.'));
  }, []);
  const [warningLetters, setWarningLetters] = useState<WarningLetter[]>(mockWarningLetters);

  useEffect(() => {
    api.get('/api/warning-letters')
      .then((data) => data)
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
      .catch((err) => { if (isForbidden(err)) setWarningLetters([]); throw err; })
      .catch(() => {
        console.warn('Gagal ambil data Surat Peringatan dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  // Sanksi manpower - foto lampiran TIDAK ikut diambil di sini (cuma
  // jumlahnya), diambil terpisah pas mau ditampilkan.
  const [sanctions, setSanctions] = useState<Sanction[]>([]);
  useEffect(() => {
    api.get('/api/sanctions')
      .then((data: any[]) => setSanctions(data.map((x) => ({
          id: x.sanctionId, manpowerId: x.employeeId ?? null, name: x.name, nik: x.nik ?? null, project: x.project,
          position: x.position ?? null, date: x.date, category: x.category, chronology: x.chronology,
          adminSanction: x.adminSanction, fine: x.fine ?? null, division: x.division ?? null, status: x.status,
          attachmentCount: x.attachmentCount || 0, createdBy: x.createdBy ?? null, createdAt: x.createdAt,
        }))))
      .catch(() => console.warn('Gagal ambil data Sanksi dari backend, pakai data kosong dulu.'));
  }, []);
  const [insuranceList, setInsuranceList] = useState<InsuranceData[]>(mockInsurance);

  useEffect(() => {
    api.get('/api/insurance')
      .then((data) => data)
      .then((data: any[]) => {
        setInsuranceList(data.map((i) => ({
          manpowerId: i.employeeId,
          manpowerName: i.employeeName,
          bpjsKetenagakerjaan: i.bpjsKetenagakerjaan,
          bpjsKesehatan: i.bpjsKesehatan,
          lastChecked: i.lastChecked,
        })));
      })
      .catch((err) => { if (isForbidden(err)) setInsuranceList([]); throw err; })
      .catch(() => console.warn('Gagal ambil data Asuransi/BPJS dari backend, pakai data contoh dulu.'));
  }, []);
  const [invoiceList, setInvoiceList] = useState<InvoiceData[]>(mockInvoices);

  useEffect(() => {
    api.get('/api/invoices')
      .then((data) => data)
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
          subtotalPayroll: inv.subtotalPayroll ?? undefined,
          managementFee: inv.managementFee ?? undefined,
          grandTotalInvoice: inv.grandTotalInvoice ?? undefined,
          budget: inv.budget ?? undefined,
          realisasi: inv.realisasi ?? undefined,
          selisihBudget: inv.selisihBudget ?? undefined,
        }));
        setInvoiceList(mapped);
      })
      .catch((err) => { if (isForbidden(err)) setInvoiceList([]); throw err; })
      .catch(() => {
        console.warn('Gagal ambil data Invoice dari backend, pakai data contoh (mock) dulu.');
      });
  }, []);
  const [salaryHistory, setSalaryHistory] = useState<SalaryHistoryEntry[]>(mockSalaryHistory);
  const [rateHistory, setRateHistory] = useState<RateHistoryEntry[]>([]);

  useEffect(() => {
    api.get('/api/rate-history')
      .then((data) => data)
      .then((data: any[]) => {
        setRateHistory(data.map((r) => ({
          id: r.entryId,
          manpowerId: r.employeeId,
          dailyRate: r.dailyRate,
          standbyRate: r.standbyRate,
          overtimeRate: r.overtimeRate,
          allowance: r.allowance,
          project: r.project ?? null,
          position: r.position ?? null,
          effectiveFrom: r.effectiveFrom,
          effectiveTo: r.effectiveTo || null,
          isActive: r.isActive,
          changedBy: r.changedBy,
          changedAt: r.changedAt,
        })));
      })
      .catch(() => console.warn('Gagal ambil data Riwayat Rate Harian dari backend, pakai data kosong dulu.'));
  }, []);
  const [projectHistory, setProjectHistory] = useState<ProjectPlacementEntry[]>(mockProjectHistory);
  const [roleHistory, setRoleHistory] = useState<RoleHistoryEntry[]>(mockRoleHistory);

  useEffect(() => {
    api.get('/api/salary-history')
      .then((data) => data)
      .then((data: any[]) => {
        setSalaryHistory(data.map((s) => ({
          id: s.entryId,
          manpowerId: s.employeeId,
          amount: s.amount,
          standbyRate: s.standbyRate || 0,
          overtimeRate: s.overtimeRate || 0,
          allowance: s.allowance || 0,
          project: s.project ?? null,
          position: s.position ?? null,
          effectiveFrom: s.effectiveFrom,
          effectiveTo: s.effectiveTo || null,
          isActive: s.isActive,
          reason: s.reason || undefined,
          changedBy: s.changedBy,
          changedAt: s.changedAt,
        })));
      })
      .catch((err) => { if (isForbidden(err)) setSalaryHistory([]); throw err; })
      .catch(() => console.warn('Gagal ambil data Riwayat Gaji dari backend, pakai data contoh dulu.'));

    api.get('/api/project-placements')
      .then((data) => data)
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
      .catch((err) => { if (isForbidden(err)) setProjectHistory([]); throw err; })
      .catch(() => console.warn('Gagal ambil data Riwayat Penempatan Proyek dari backend, pakai data contoh dulu.'));

    api.get('/api/role-history')
      .then((data) => data)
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
      .catch((err) => { if (isForbidden(err)) setRoleHistory([]); throw err; })
      .catch(() => console.warn('Gagal ambil data Riwayat Jabatan dari backend, pakai data contoh dulu.'));
  }, []);
  const [fitToWorkRecords, setFitToWorkRecords] = useState<FitToWorkEntry[]>([]);

  useEffect(() => {
    api.get('/api/fit-to-work')
      .then((data) => data)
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

  useEffect(() => {
    api.get('/api/reference-list')
      .then((data) => data)
      .then((data: { type: string; value: string }[]) => {
        const roles = data.filter((d) => d.type === 'role').map((d) => d.value);
        const projects = data.filter((d) => d.type === 'project').map((d) => d.value);
        // Cuma di-apply kalau backend beneran punya isinya - kalau kosong
        // (instalasi baru/belum pernah nambah apa-apa), tetap pakai daftar
        // contoh bawaan di atas biar app nggak keliatan kosong melompong.
        if (roles.length > 0) setAvailableRoles(roles);
        if (projects.length > 0) setAvailableProjects(projects);
      })
      .catch(() => console.warn('Gagal ambil daftar Role & Project dari backend, pakai daftar contoh dulu.'));
  }, []);

  const [projectBudgets, setProjectBudgets] = useState<Record<string, number>>({});
  const [projectMeta, setProjectMeta] = useState<Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai'; dateStart: string; dateEnd: string }>>({});

  useEffect(() => {
    api.get('/api/project-meta')
      .then((data) => data)
      .then((data: any[]) => {
        const mapped: Record<string, { manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai'; dateStart: string; dateEnd: string }> = {};
        const mappedBudgets: Record<string, number> = {};
        data.forEach((p) => {
          mapped[p.projectName] = {
            manager: p.manager || '',
            divisi: p.divisi || '',
            status: p.status || 'Belum Mulai',
            dateStart: p.dateStart || '',
            dateEnd: p.dateEnd || '',
          };
          if (p.budget !== null && p.budget !== undefined) {
            mappedBudgets[p.projectName] = p.budget;
          }
        });
        setProjectMeta(mapped);
        // Budget cuma di-apply kalau backend beneran punya datanya - kalau
        // nggak, biarin projectBudgets tetap kosong (widget yang pakai udah
        // ada fallback default sendiri).
        if (Object.keys(mappedBudgets).length > 0) {
          setProjectBudgets((prev) => ({ ...prev, ...mappedBudgets }));
        }
      })
      .catch(() => console.warn('Gagal ambil data Meta Proyek dari backend, pakai data kosong dulu.'));
  }, []);
  const [employeeDetailTarget, setEmployeeDetailTarget] = useState<string | null>(null);

  // ==========================================================================
  // REALTIME SYNC (Socket.IO) - dengerin event dari backend (dikirim tiap ada
  // create/update/delete lewat REST API, oleh SIAPAPUN yang lagi pakai app
  // ini) terus update state yang relevan LANGSUNG, tanpa fetch ulang semuanya.
  // Data awal & operasi simpan/hapus TETAP lewat REST API seperti biasa -
  // socket ini CUMA notifikasi tambahan biar user lain ikut lihat perubahan
  // secara realtime.
  // ==========================================================================
  const socket = socketRef;
  const connected = socketConnected;
  const { showToast } = useToast();

  // Kasih tau user kalau koneksi realtime putus/nyambung lagi (bukan pas
  // pertama kali app dibuka - cuma pas beneran ada perubahan status).
  const [socketEverConnected, setSocketEverConnected] = useState(false);
  useEffect(() => {
    if (connected) {
      if (socketEverConnected) showToast('Koneksi realtime tersambung kembali', 'success');
      setSocketEverConnected(true);
    } else if (socketEverConnected) {
      showToast('Koneksi realtime terputus - mencoba menyambung ulang...', 'warning');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  useEffect(() => {
    if (!socket) return;

    const upsertBy = <T,>(list: T[], item: T, keyFn: (x: T) => string): T[] => {
      const key = keyFn(item);
      const idx = list.findIndex((x) => keyFn(x) === key);
      if (idx >= 0) {
        const next = [...list];
        next[idx] = item;
        return next;
      }
      return [item, ...list];
    };
    const removeBy = <T,>(list: T[], key: string, keyFn: (x: T) => string): T[] =>
      list.filter((x) => keyFn(x) !== key);

    // ---- Employee ----
    const onEmployeeChange = (e: any) => {
      const mapped: Employee = {
        id: e.employeeId, nik: e.nik, fullName: e.fullName, birthDate: e.birthDate, phone: e.phone,
        email: e.email || '', address: e.address || '', emergencyContactPhone: e.emergencyContactPhone || '',
        role: e.role || undefined, project: e.project || undefined, employeeType: e.employeeType || undefined,
        basicSalary: e.basicSalary ?? undefined, dailyRate: e.dailyRate ?? undefined, standbyRate: e.standbyRate ?? undefined,
        overtimeRate: e.overtimeRate ?? undefined, allowance: e.allowance ?? undefined,
      };
      setEmployees((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onEmployeeDeleted = (p: { id: string }) => setEmployees((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Manpower ----
    const onManpowerChange = (m: any) => {
      const mapped: Manpower = {
        id: m.employeeId, name: m.name, role: m.role, project: m.project, employeeType: m.employeeType || undefined,
        status: m.status, shift: m.shift || undefined, overtimeHours: m.overtimeHours || 0,
        dailyRate: m.dailyRate || undefined, standbyRate: m.standbyRate || undefined, basicSalary: m.basicSalary || undefined,
        allowance: m.allowance || undefined, overtimeRate: m.overtimeRate || undefined,
      };
      setManpowerList((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onManpowerDeleted = (p: { id: string }) => setManpowerList((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Attendance (dikelompokkan per tanggal - butuh penanganan khusus) ----
    const onAttendanceChange = (r: any) => {
      const record: Manpower = {
        id: r.employeeId, name: r.name, role: r.role, project: r.project, employeeType: r.employeeType || undefined,
        status: r.status, shift: r.shift || undefined, overtimeHours: r.overtimeHours || 0,
        allowanceGiven: !!r.allowanceGiven, dailyRate: r.dailyRate ?? undefined, standbyRate: r.standbyRate ?? undefined,
        overtimeRate: r.overtimeRate ?? undefined, updatedBy: r.updatedBy || undefined, updatedAt: r.updatedAt || undefined,
      };
      setAttendanceHistory((prev) => {
        const idx = prev.findIndex((d) => d.date === r.date);
        if (idx >= 0) {
          // Kunci id + project: orang yang sama bisa punya absensi di project
          // lain pada tanggal yang sama - jangan sampai saling timpa.
          const recs = upsertBy(prev[idx].records, record, (x) => `${x.id}|${x.project}`);
          const next = [...prev];
          next[idx] = { ...next[idx], records: recs };
          return next;
        }
        return [...prev, { date: r.date, records: [record] }].sort((a, b) => b.date.localeCompare(a.date));
      });
    };
    const onAttendanceDeleted = (p: { date: string; employeeId: string; project?: string }) => {
      setAttendanceHistory((prev) => prev.map((d) =>
        d.date === p.date ? { ...d, records: d.records.filter((r) => !(r.id === p.employeeId && (!p.project || r.project === p.project))) } : d
      ));
    };

    // ---- Warning Letter ----
    const onWarningLetterChange = (l: any) => {
      const mapped: WarningLetter = {
        id: l.letterId, manpowerId: l.employeeId, manpowerName: l.employeeName, project: l.project, role: l.role,
        type: l.type, dateIssued: l.dateIssued, reason: l.reason, status: l.status, notes: l.notes || undefined,
        authorizedBy: l.authorizedBy,
      };
      setWarningLetters((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onWarningLetterDeleted = (p: { id: string }) => setWarningLetters((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Sanksi ----
    const onSanctionChange = (x: any) => {
      const mapped: Sanction = {
          id: x.sanctionId, manpowerId: x.employeeId ?? null, name: x.name, nik: x.nik ?? null, project: x.project,
          position: x.position ?? null, date: x.date, category: x.category, chronology: x.chronology,
          adminSanction: x.adminSanction, fine: x.fine ?? null, division: x.division ?? null, status: x.status,
          attachmentCount: x.attachmentCount || 0, createdBy: x.createdBy ?? null, createdAt: x.createdAt,
        };
      setSanctions((prev) => upsertBy(prev, mapped, (s) => s.id));
    };
    const onSanctionDeleted = (p: { id: string }) => setSanctions((prev) => removeBy(prev, p.id, (s) => s.id));

    // ---- Invoice ----
    const onInvoiceChange = (inv: any) => {
      const mapped: InvoiceData = {
        id: inv.invoiceId, tanggal: inv.tanggal, kodeProject: inv.kodeProject, rekTujuan: inv.rekTujuan,
        fixCost: inv.fixCost, varCost: inv.varCost, remark: inv.remark, status: inv.status,
        subtotalPayroll: inv.subtotalPayroll ?? undefined, managementFee: inv.managementFee ?? undefined,
        grandTotalInvoice: inv.grandTotalInvoice ?? undefined, budget: inv.budget ?? undefined,
        realisasi: inv.realisasi ?? undefined, selisihBudget: inv.selisihBudget ?? undefined,
      };
      setInvoiceList((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onInvoiceDeleted = (p: { id: string }) => setInvoiceList((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Fit to Work ----
    const onFitToWorkChange = (f: any) => {
      const mapped: FitToWorkEntry = {
        id: f.entryId, manpowerId: f.employeeId, date: f.date, items: f.items || {}, notes: f.notes || '',
        checkedBy: f.checkedBy || '', isFit: f.isFit,
      };
      setFitToWorkRecords((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onFitToWorkDeleted = (p: { id: string }) => setFitToWorkRecords((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Role History ----
    const onRoleHistoryChange = (r: any) => {
      const mapped: RoleHistoryEntry = { id: r.entryId, manpowerId: r.employeeId, role: r.role, dateStart: r.dateStart, dateEnd: r.dateEnd || null, isActive: r.isActive };
      setRoleHistory((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onRoleHistoryDeleted = (p: { id: string }) => setRoleHistory((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Project Placement ----
    const onProjectPlacementChange = (p: any) => {
      const mapped: ProjectPlacementEntry = { id: p.entryId, manpowerId: p.employeeId, project: p.project, dateStart: p.dateStart, dateEnd: p.dateEnd || null, isActive: p.isActive };
      setProjectHistory((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onProjectPlacementDeleted = (p: { id: string }) => setProjectHistory((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Salary History ----
    const onSalaryHistoryChange = (s: any) => {
      const mapped: SalaryHistoryEntry = { id: s.entryId, manpowerId: s.employeeId, amount: s.amount, standbyRate: s.standbyRate || 0, overtimeRate: s.overtimeRate || 0, allowance: s.allowance || 0, project: s.project ?? null, position: s.position ?? null, effectiveFrom: s.effectiveFrom, effectiveTo: s.effectiveTo || null, isActive: s.isActive, reason: s.reason || undefined, changedBy: s.changedBy, changedAt: s.changedAt };
      setSalaryHistory((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onSalaryHistoryDeleted = (p: { id: string }) => setSalaryHistory((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Rate History ----
    const onRateHistoryChange = (r: any) => {
      const mapped: RateHistoryEntry = { id: r.entryId, manpowerId: r.employeeId, dailyRate: r.dailyRate, standbyRate: r.standbyRate, overtimeRate: r.overtimeRate, allowance: r.allowance, project: r.project ?? null, position: r.position ?? null, effectiveFrom: r.effectiveFrom, effectiveTo: r.effectiveTo || null, isActive: r.isActive, changedBy: r.changedBy, changedAt: r.changedAt };
      setRateHistory((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onRateHistoryDeleted = (p: { id: string }) => setRateHistory((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- KPI ----
    const onKpiChange = (k: any) => {
      const mapped: KpiData = { id: k.kpiId, name: k.name, score: k.score, trend: k.trend };
      setKpiList((prev) => upsertBy(prev, mapped, (x) => x.id));
    };
    const onKpiDeleted = (p: { id: string }) => setKpiList((prev) => removeBy(prev, p.id, (x) => x.id));

    // ---- Insurance (keyed by manpowerId, bukan id) ----
    const onInsuranceChange = (i: any) => {
      const mapped: InsuranceData = { manpowerId: i.employeeId, manpowerName: i.employeeName, bpjsKetenagakerjaan: i.bpjsKetenagakerjaan, bpjsKesehatan: i.bpjsKesehatan, lastChecked: i.lastChecked };
      setInsuranceList((prev) => upsertBy(prev, mapped, (x) => x.manpowerId));
    };
    const onInsuranceDeleted = (p: { id: string }) => setInsuranceList((prev) => removeBy(prev, p.id, (x) => x.manpowerId));

    // ---- Project Meta (Record, bukan array - butuh penanganan khusus) ----
    const onProjectMetaChange = (p: any) => {
      setProjectMeta((prev) => ({
        ...prev,
        [p.projectName]: {
          manager: p.manager || '', divisi: p.divisi || '', status: p.status || 'Belum Mulai',
          dateStart: p.dateStart || '', dateEnd: p.dateEnd || '',
        },
      }));
      if (p.budget !== null && p.budget !== undefined) {
        setProjectBudgets((prev) => ({ ...prev, [p.projectName]: p.budget }));
      }
    };
    const onProjectMetaDeleted = (p: { projectName: string }) => {
      setProjectMeta((prev) => {
        const next = { ...prev };
        delete next[p.projectName];
        return next;
      });
    };

    // ---- Reference List (Role/Project) ----
    const onReferenceListChange = (r: { type: string; value: string }) => {
      if (r.type === 'role') setAvailableRoles((prev) => (prev.includes(r.value) ? prev : [...prev, r.value]));
      else if (r.type === 'project') setAvailableProjects((prev) => (prev.includes(r.value) ? prev : [...prev, r.value]));
    };
    const onReferenceListDeleted = (p: { type: string; value: string }) => {
      if (p.type === 'role') setAvailableRoles((prev) => prev.filter((r) => r !== p.value));
      else if (p.type === 'project') setAvailableProjects((prev) => prev.filter((r) => r !== p.value));
    };

    socket.on('employee:created', onEmployeeChange);
    socket.on('employee:updated', onEmployeeChange);
    socket.on('employee:deleted', onEmployeeDeleted);
    socket.on('manpower:created', onManpowerChange);
    socket.on('manpower:updated', onManpowerChange);
    socket.on('manpower:deleted', onManpowerDeleted);
    socket.on('attendance:updated', onAttendanceChange);
    socket.on('attendance:deleted', onAttendanceDeleted);
    socket.on('warning-letter:created', onWarningLetterChange);
    socket.on('warning-letter:updated', onWarningLetterChange);
    socket.on('warning-letter:deleted', onWarningLetterDeleted);
    socket.on('sanction:created', onSanctionChange);
    socket.on('sanction:updated', onSanctionChange);
    socket.on('sanction:deleted', onSanctionDeleted);
    socket.on('invoice:created', onInvoiceChange);
    socket.on('invoice:updated', onInvoiceChange);
    socket.on('invoice:deleted', onInvoiceDeleted);
    socket.on('fit-to-work:created', onFitToWorkChange);
    socket.on('fit-to-work:updated', onFitToWorkChange);
    socket.on('fit-to-work:deleted', onFitToWorkDeleted);
    socket.on('role-history:created', onRoleHistoryChange);
    socket.on('role-history:updated', onRoleHistoryChange);
    socket.on('role-history:deleted', onRoleHistoryDeleted);
    socket.on('project-placement:created', onProjectPlacementChange);
    socket.on('project-placement:updated', onProjectPlacementChange);
    socket.on('project-placement:deleted', onProjectPlacementDeleted);
    socket.on('salary-history:created', onSalaryHistoryChange);
    socket.on('salary-history:updated', onSalaryHistoryChange);
    socket.on('salary-history:deleted', onSalaryHistoryDeleted);
    socket.on('rate-history:created', onRateHistoryChange);
    socket.on('rate-history:updated', onRateHistoryChange);
    socket.on('rate-history:deleted', onRateHistoryDeleted);
    socket.on('kpi:created', onKpiChange);
    socket.on('kpi:updated', onKpiChange);
    socket.on('kpi:deleted', onKpiDeleted);
    socket.on('insurance:created', onInsuranceChange);
    socket.on('insurance:updated', onInsuranceChange);
    socket.on('insurance:deleted', onInsuranceDeleted);
    socket.on('project-meta:updated', onProjectMetaChange);
    socket.on('project-meta:deleted', onProjectMetaDeleted);
    socket.on('reference-list:created', onReferenceListChange);
    socket.on('reference-list:deleted', onReferenceListDeleted);

    return () => {
      socket.off('employee:created', onEmployeeChange);
      socket.off('employee:updated', onEmployeeChange);
      socket.off('employee:deleted', onEmployeeDeleted);
      socket.off('manpower:created', onManpowerChange);
      socket.off('manpower:updated', onManpowerChange);
      socket.off('manpower:deleted', onManpowerDeleted);
      socket.off('attendance:updated', onAttendanceChange);
      socket.off('attendance:deleted', onAttendanceDeleted);
      socket.off('warning-letter:created', onWarningLetterChange);
      socket.off('warning-letter:updated', onWarningLetterChange);
      socket.off('warning-letter:deleted', onWarningLetterDeleted);
      socket.off('sanction:created', onSanctionChange);
      socket.off('sanction:updated', onSanctionChange);
      socket.off('sanction:deleted', onSanctionDeleted);
      socket.off('invoice:created', onInvoiceChange);
      socket.off('invoice:updated', onInvoiceChange);
      socket.off('invoice:deleted', onInvoiceDeleted);
      socket.off('fit-to-work:created', onFitToWorkChange);
      socket.off('fit-to-work:updated', onFitToWorkChange);
      socket.off('fit-to-work:deleted', onFitToWorkDeleted);
      socket.off('role-history:created', onRoleHistoryChange);
      socket.off('role-history:updated', onRoleHistoryChange);
      socket.off('role-history:deleted', onRoleHistoryDeleted);
      socket.off('project-placement:created', onProjectPlacementChange);
      socket.off('project-placement:updated', onProjectPlacementChange);
      socket.off('project-placement:deleted', onProjectPlacementDeleted);
      socket.off('salary-history:created', onSalaryHistoryChange);
      socket.off('salary-history:updated', onSalaryHistoryChange);
      socket.off('salary-history:deleted', onSalaryHistoryDeleted);
      socket.off('rate-history:created', onRateHistoryChange);
      socket.off('rate-history:updated', onRateHistoryChange);
      socket.off('rate-history:deleted', onRateHistoryDeleted);
      socket.off('kpi:created', onKpiChange);
      socket.off('kpi:updated', onKpiChange);
      socket.off('kpi:deleted', onKpiDeleted);
      socket.off('insurance:created', onInsuranceChange);
      socket.off('insurance:updated', onInsuranceChange);
      socket.off('insurance:deleted', onInsuranceDeleted);
      socket.off('project-meta:updated', onProjectMetaChange);
      socket.off('project-meta:deleted', onProjectMetaDeleted);
      socket.off('reference-list:created', onReferenceListChange);
      socket.off('reference-list:deleted', onReferenceListDeleted);
    };
  }, [socket]);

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
      sanctions,
      setSanctions,
      insuranceList,
      setInsuranceList,
      invoiceList,
      setInvoiceList,
      salaryHistory,
      setSalaryHistory,
      rateHistory,
      setRateHistory,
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