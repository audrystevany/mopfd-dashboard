import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Search, Edit2, Check, X, Plus, Filter,
  Coins, Download, AlertCircle, CheckCircle2, Trash2,
  XCircle, Settings, UserPlus, UserCheck, History, Clock
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { Role, Manpower, Employee, SalaryHistoryEntry, ProjectPlacementEntry, RoleHistoryEntry } from '../types';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { resolveHarianRate, resolveBulananRate } from '../lib/rateResolver';
import { useConfirm } from '../context/ConfirmContext';

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function BaseDataManpowerWidget({ role, detailed = false, onNavigate }: { role: Role; detailed?: boolean; onNavigate?: () => void }) {
  // employees = master data (Database Karyawan) -> single source of truth
  // manpowerList = data payroll/finansial yang berelasi 1:1 ke employees via id
  // salaryHistory = riwayat gaji per-manpower dengan effective date (terpisah dari
  // manpowerList supaya histori tidak pernah tertimpa/terhapus saat gaji berubah)
  const { manpowerList, setManpowerList, employees, setEmployees, salaryHistory, setSalaryHistory, rateHistory, attendanceHistory, setAttendanceHistory, projectHistory, setProjectHistory, roleHistory, setRoleHistory, availableRoles, availableProjects, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();

  // CATATAN: pemuatan data manpower DIHAPUS dari sini.
  //
  // Kode lama memanggil http://localhost:3000/api/manpower langsung dengan
  // header "x-user-role": "HR & Payroll Mgr" yang di-hardcode. Dua masalah:
  //   1. URL localhost -> putus begitu aplikasi diakses dari perangkat/host lain
  //   2. Role dikirim dari sisi client -> bukan pengaman, dan sekarang memang
  //      sudah tidak dipakai lagi oleh backend
  //
  // Data manpower sudah tersedia lewat AppContext (store.tsx), yang mengambil
  // data dengan token login yang benar dan tersinkron realtime.

  // Search and Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("Semua");

  // Notification Toast
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    overtimeRate: number;
    allowance: number;
    standbyRate: number;
    dailyRate: number;
    role: string;
    project: string;
  }>({
    overtimeRate: 0,
    allowance: 0,
    standbyRate: 0,
    dailyRate: 0,
    role: "",
    project: ""
  });

  // ------------------------------------------------------------------
  // RIWAYAT GAJI (Salary History) - effective-dated, terpisah dari manpowerList.
  // ------------------------------------------------------------------
  const [riwayatGajiId, setRiwayatGajiId] = useState<string | null>(null);
  const [showUbahGajiForm, setShowUbahGajiForm] = useState(false);
  const [ubahGajiForm, setUbahGajiForm] = useState({ amount: "", effectiveFrom: "", reason: "" });
  const [ubahGajiError, setUbahGajiError] = useState("");

  const addDaysStr = (dateStr: string, n: number) => {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // PENTING: pakai getFullYear/getMonth/getDate (waktu LOKAL), BUKAN
  // toISOString() (yang konversi ke UTC dulu) - soalnya toISOString() bisa
  // ngasih tanggal "kemarin" kalau dipanggil malem hari WIB (UTC+7), gara-gara
  // beda zona waktu. Ini yang bikin penugasan kadang "salah tanggal mulai"
  // dan kelihatan kayak ilang pas Absensi/Tim & Penugasan dicek ulang.
  const toTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // Gaji aktif DEFAULT (project kosong). Periode khusus project (karyawan yang
  // di >1 project) dikelola terpisah & nggak boleh ikut ketutup waktu "Ubah Gaji".
  const getActiveSalaryEntry = (manpowerId: string): SalaryHistoryEntry | null =>
    salaryHistory.find((s) => s.manpowerId === manpowerId && s.isActive && !s.project) || null;

  const getSalaryHistoryFor = (manpowerId: string): SalaryHistoryEntry[] =>
    [...salaryHistory]
      .filter((s) => s.manpowerId === manpowerId)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  const openRiwayatGaji = (manpowerId: string) => {
    setRiwayatGajiId(manpowerId);
    setShowUbahGajiForm(false);
    setUbahGajiError("");
    setUbahGajiForm({ amount: "", effectiveFrom: "", reason: "" });
  };

  // Simpan perubahan gaji: tutup record aktif lama (effective_to = H-1 dari tanggal
  // mulai baru, is_active=false), lalu buat record baru is_active=true. Riwayat lama
  // TIDAK PERNAH diupdate/dihapus nominalnya - cuma status & effective_to yang berubah.
  const handleSubmitUbahGaji = () => {
    if (!riwayatGajiId) return;
    setUbahGajiError("");

    const amount = parseInt(ubahGajiForm.amount, 10);
    if (!amount || amount <= 0) {
      setUbahGajiError("Nominal gaji baru wajib diisi dan harus lebih dari 0.");
      return;
    }
    if (!ubahGajiForm.effectiveFrom) {
      setUbahGajiError("Tanggal mulai berlaku wajib diisi.");
      return;
    }

    const activeEntry = getActiveSalaryEntry(riwayatGajiId);
    const history = getSalaryHistoryFor(riwayatGajiId);

    // Validasi: tanggal mulai baru tidak boleh bertabrakan dengan histori yang sudah ada
    // (harus setelah effective_from record aktif saat ini, dan belum pernah dipakai).
    if (activeEntry && ubahGajiForm.effectiveFrom <= activeEntry.effectiveFrom) {
      setUbahGajiError(`Tanggal mulai berlaku harus SETELAH ${activeEntry.effectiveFrom} (tanggal mulai gaji yang sedang aktif).`);
      return;
    }
    if (history.some((h) => !h.project && h.effectiveFrom === ubahGajiForm.effectiveFrom)) {
      setUbahGajiError("Sudah ada record gaji dengan tanggal mulai berlaku yang sama.");
      return;
    }

    const nowIso = new Date().toISOString(); // catatan: idealnya waktu server, ini waktu klien (belum ada backend)
    const changedBy = role; // proxy user yang sedang login (belum ada sistem akun individual)

    setSalaryHistory((prev) => {
      const next = prev.map((s) =>
        s.manpowerId === riwayatGajiId && s.isActive && !s.project
          ? { ...s, isActive: false, effectiveTo: addDaysStr(ubahGajiForm.effectiveFrom, -1) }
          : s
      );
      const newEntry: SalaryHistoryEntry = {
        id: `SAL-${riwayatGajiId}-${Date.now()}`,
        manpowerId: riwayatGajiId,
        amount,
        effectiveFrom: ubahGajiForm.effectiveFrom,
        effectiveTo: null,
        isActive: true,
        reason: ubahGajiForm.reason || undefined,
        changedBy,
        changedAt: nowIso,
      };

      // Sync ke backend: tutup entry lama yang masih aktif (kalau ada), lalu bikin entry baru.
      if (activeEntry) {
        api.put(`/api/salary-history/${activeEntry.id}`, { isActive: false, effectiveTo: addDaysStr(ubahGajiForm.effectiveFrom, -1) }).catch(() => console.warn('Gagal update Riwayat Gaji lama ke backend.'));
      }
      api.post('/api/salary-history', {
          entryId: newEntry.id,
          employeeId: newEntry.manpowerId,
          amount: newEntry.amount,
          effectiveFrom: newEntry.effectiveFrom,
          effectiveTo: newEntry.effectiveTo,
          isActive: newEntry.isActive,
          reason: newEntry.reason || null,
          changedBy: newEntry.changedBy,
          changedAt: newEntry.changedAt,
        }).catch(() => console.warn('Gagal simpan Riwayat Gaji baru ke backend - data cuma ada di tampilan ini, hilang kalau di-refresh.'));

      return [newEntry, ...next];
    });

    // Sinkronkan gaji aktif ke manpowerList juga, supaya modul lain yang masih baca
    // m.basicSalary langsung (Slip Gaji, Proyeksi, dsb) tetap menampilkan nominal terbaru.
    setManpowerList((prev) => prev.map((m) => (m.id === riwayatGajiId ? { ...m, basicSalary: amount } : m)));

    setShowUbahGajiForm(false);
    setUbahGajiForm({ amount: "", effectiveFrom: "", reason: "" });
    triggerNotification("Gaji baru berhasil disimpan. Riwayat gaji sebelumnya tetap tersimpan utuh.");
  };

  // Referensi Role & Project sekarang diambil dari context (dikelola terpusat lewat
  // "Kelola Role & Project" di halaman Project/Operations, bukan lagi di sini).

  // ------------------------------------------------------------------
  // "ATUR GAJI" — menggantikan form "Tambah Manpower" lama.
  // Tidak lagi input nama/KTP baru dari nol. Admin cuma MEMILIH karyawan
  // yang sudah terdaftar di Database Karyawan (employees) dan belum
  // punya data payroll, lalu isi nominal gajinya saja.
  // ------------------------------------------------------------------
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  // Rate (Gaji Harian/Standby/Overtime/Allowance/Gaji Pokok) TIDAK diinput manual
  // lagi di sini - diambil langsung dari master Employee (Database Karyawan).
  const [assignRole, setAssignRole] = useState("");
  const [assignProject, setAssignProject] = useState("");

  // Karyawan yang sudah ada di Database Karyawan TAPI belum punya record payroll -
  // ATAU record payroll-nya ADA tapi namanya BEDA dari master (data basi, biasanya
  // karena ID ini dulu kepakai karyawan lain yang udah dihapus terus kepakai lagi).
  const unassignedEmployees = useMemo(
    () => employees.filter((e) => {
      const mp = manpowerList.find((m) => m.id === e.id);
      return !mp || mp.name !== e.fullName;
    }),
    [employees, manpowerList]
  );

  const filteredUnassigned = unassignedEmployees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(employeeSearchQuery.toLowerCase()) ||
      e.nik.includes(employeeSearchQuery)
  );

  const selectedEmployee = employees.find((e) => e.id === selectedEmployeeId) || null;

  useEffect(() => {
    if (selectedEmployee) {
      setAssignRole(selectedEmployee.role || availableRoles[0] || "");
      setAssignProject(selectedEmployee.project || availableProjects[0] || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmployeeId]);

  const resetAssignForm = () => {
    setEmployeeSearchQuery("");
    setSelectedEmployeeId(null);
    setAssignRole(availableRoles[0] || "");
    setAssignProject(availableProjects[0] || "");
  };

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const formatIDR = (num: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);
  };

  if (!detailed) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="mb-0">Base Data Manpower</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Gaji & Overtime</span>
          </div>
          <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">Master DB</span>
        </div>

        <div className="space-y-4 mt-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500 font-medium">Total Karyawan</span>
            <span className="font-bold text-slate-900 font-mono">{manpowerList.length} org</span>
          </div>
          <div className="flex justify-between items-center text-xs border-b border-slate-100 pb-3">
            <span className="text-slate-500 font-medium">Rata-rata Rate Overtime</span>
            <span className="font-bold text-amber-600 font-mono">
              {formatIDR(
                Math.round(
                  manpowerList.reduce(
                    (acc, curr) => acc + (curr.overtimeRate ?? 0),
                    0
                  ) / (manpowerList.length || 1)
                )
              )}/jam
            </span>
          </div>

          <button
            onClick={onNavigate}
            className="w-full flex items-center justify-center py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all gap-1.5 shadow-sm mt-1"
          >
            <Users className="w-3.5 h-3.5" />
            Kelola Base Data
          </button>
        </div>
      </Card>
    );
  }

  const handleStartEdit = (m: Manpower) => {
    const emp = employees.find((e) => e.id === m.id);
    setEditingId(m.id);
    setEditForm({
      overtimeRate: m.overtimeRate || 0,
      allowance: m.allowance || 0,
      standbyRate: m.standbyRate || 0,
      dailyRate: m.dailyRate || 0,
      role: emp?.role ?? m.role,
      project: emp?.project ?? m.project
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  // Cari tanggal terakhir karyawan tercatat kerja (status Hadir) di suatu proyek,
  // berdasarkan absensi. Dipakai sebagai "tanggal terakhir kerja" saat karyawan pindah proyek.
  const getLastWorkDate = (manpowerId: string, project: string): string | null => {
    let last: string | null = null;
    attendanceHistory.forEach((day) => {
      const rec = day.records.find((r) => r.id === manpowerId && r.project === project && r.status === 'Hadir');
      if (rec && (!last || day.date > last)) last = day.date;
    });
    return last;
  };

  // Begitu karyawan baru di-assign ke proyek, langsung masukin dia ke Absensi hari ini
  // (default Tidak Hadir, tinggal diubah manual di Absensi kalau orangnya beneran masuk hari itu).
  const addToTodayAttendance = (manpower: Manpower) => {
    const today = toTodayStr();
    const record: Manpower = {
      ...manpower,
      status: 'Tidak Hadir',
      shift: undefined,
      overtimeHours: 0,
    };
    setAttendanceHistory((prev) => {
      const idx = prev.findIndex((h) => h.date === today);
      if (idx >= 0) {
        if (prev[idx].records.some((r) => r.id === manpower.id)) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], records: [...next[idx].records, record] };
        return next;
      }
      return [...prev, { date: today, records: [record] }].sort((a, b) => b.date.localeCompare(a.date));
    });

    // Sebelumnya cuma nyimpen di state lokal doang, sekarang dikirim ke backend juga.
    api.post('/api/attendance', {
        date: today,
        employeeId: record.id,
        name: record.name,
        role: record.role,
        project: record.project,
        employeeType: record.employeeType || null,
        status: record.status,
        shift: record.shift || null,
        overtimeHours: record.overtimeHours || 0,
        dailyRate: record.dailyRate ?? null,
        standbyRate: record.standbyRate ?? null,
        overtimeRate: record.overtimeRate ?? null,
      }).catch(() => console.warn('Gagal simpan absensi awal ke backend.'));
  };

  const handleSaveEdit = (id: string) => {
    const current = manpowerList.find((m) => m.id === id);
    const linkedEmployee = employees.find((e) => e.id === id);
    const projectChanged = current && current.project !== editForm.project;
    const roleChanged = current && current.role !== editForm.role;
    const today = toTodayStr();

    // Cuma Role & Project yang bisa diedit di sini sekarang - rate (Gaji
    // Harian/Standby/Overtime/Allowance/Gaji Pokok) SUDAH TIDAK BISA diedit
    // dari sini lagi, harus lewat Database Karyawan. Tiap kali disimpan,
    // rate-nya di-refresh ulang dari master Employee biar selalu sinkron.
    setManpowerList(prev => prev.map(m => {
      if (m.id === id) {
        return {
          ...m,
          overtimeRate: linkedEmployee?.overtimeRate ?? m.overtimeRate,
          allowance: linkedEmployee?.allowance ?? m.allowance,
          standbyRate: linkedEmployee?.standbyRate ?? m.standbyRate,
          dailyRate: linkedEmployee?.dailyRate ?? m.dailyRate,
          role: editForm.role,
          project: editForm.project
        };
      }
      return m;
    }));

    api.put(`/api/manpower/${id}`, {
      overtimeRate: linkedEmployee?.overtimeRate ?? current?.overtimeRate ?? 0,
      allowance: linkedEmployee?.allowance ?? current?.allowance ?? 0,
      standbyRate: linkedEmployee?.standbyRate ?? current?.standbyRate ?? 0,
      dailyRate: linkedEmployee?.dailyRate ?? current?.dailyRate ?? 0,
      role: editForm.role,
      project: editForm.project,
    }).catch((err) => {
      console.error('Gagal update manpower ke backend:', err);
      alert(`Gagal menyimpan perubahan ke database: ${err.message}\n\nCoba ulangi lagi.`);
    });

    // Role & Project adalah data employment -> sinkronkan balik ke master
    // Database Karyawan (employees) juga, supaya kedua tabel tetap konsisten.
    setEmployees(prev => prev.map(e => {
      if (e.id === id) {
        return { ...e, role: editForm.role, project: editForm.project };
      }
      return e;
    }));

    // Karyawan pindah proyek -> tutup penempatan lama (isi tanggal terakhir kerja dari
    // absensi terakhir di proyek itu), lalu buka penempatan baru. Riwayat lama TETAP
    // tersimpan, tidak dihapus/ditimpa.
    if (projectChanged && current) {
      const lastWorkDate = getLastWorkDate(id, current.project) || today;
      // Cuma tutup placement utk PROJECT LAMA yang sedang diganti (bukan "any"
      // placement aktif) - karyawan sekarang bisa punya placement aktif lain
      // yang concurrent (ditambahkan lewat "Tambah ke Project" di modul lain)
      // dan itu TIDAK boleh ikut ketutup cuma gara-gara primary project-nya diedit.
      const oldActivePlacement = projectHistory.find((p) => p.manpowerId === id && p.project === current.project && p.isActive);
      setProjectHistory((prev) => {
        const closed = prev.map((p) =>
          p.manpowerId === id && p.project === current.project && p.isActive ? { ...p, isActive: false, dateEnd: lastWorkDate } : p
        );
        const newEntry: ProjectPlacementEntry = {
          id: `PLC-${id}-${Date.now()}`,
          manpowerId: id,
          project: editForm.project,
          dateStart: today,
          dateEnd: null,
          isActive: true,
        };

        if (oldActivePlacement) {
          api.put(`/api/project-placements/${oldActivePlacement.id}`, { isActive: false, dateEnd: lastWorkDate }).catch((err) => {
            console.error('Gagal update Riwayat Penempatan lama ke backend:', err);
          });
        }
        api.post('/api/project-placements', {
          entryId: newEntry.id,
          employeeId: newEntry.manpowerId,
          project: newEntry.project,
          dateStart: newEntry.dateStart,
          dateEnd: newEntry.dateEnd,
          isActive: newEntry.isActive,
        }).catch((err) => {
          console.error('Gagal simpan Riwayat Penempatan baru ke backend:', err);
          alert(`Gagal menyimpan penempatan proyek baru ke database: ${err.message}\n\nCoba simpan ulang perubahan proyeknya.`);
        });

        return [newEntry, ...closed];
      });
    }

    // Role berubah (promosi/mutasi jabatan, terlepas dari proyeknya berubah atau tidak)
    // -> tutup riwayat jabatan lama, buka yang baru. Sama persis pola Riwayat Gaji & Proyek.
    if (roleChanged && current) {
      const oldActiveRole = roleHistory.find((r) => r.manpowerId === id && r.isActive);
      setRoleHistory((prev) => {
        const closed = prev.map((r) =>
          r.manpowerId === id && r.isActive ? { ...r, isActive: false, dateEnd: today } : r
        );
        const newEntry: RoleHistoryEntry = {
          id: `ROL-${id}-${Date.now()}`,
          manpowerId: id,
          role: editForm.role,
          dateStart: today,
          dateEnd: null,
          isActive: true,
        };

        if (oldActiveRole) {
          api.put(`/api/role-history/${oldActiveRole.id}`, { isActive: false, dateEnd: today }).catch((err) => {
            console.error('Gagal update Riwayat Jabatan lama ke backend:', err);
          });
        }
        api.post('/api/role-history', {
          entryId: newEntry.id,
          employeeId: newEntry.manpowerId,
          role: newEntry.role,
          dateStart: newEntry.dateStart,
          dateEnd: newEntry.dateEnd,
          isActive: newEntry.isActive,
        }).catch((err) => {
          console.error('Gagal simpan Riwayat Jabatan baru ke backend:', err);
          alert(`Gagal menyimpan riwayat jabatan baru ke database: ${err.message}\n\nCoba simpan ulang perubahan jabatannya.`);
        });

        return [newEntry, ...closed];
      });
    }

    if (projectChanged && roleChanged && current) {
      triggerNotification(`${current.name} pindah dari "${current.project}" (${current.role}) ke "${editForm.project}" (${editForm.role}). Riwayat proyek & jabatan tercatat.`);
    } else if (projectChanged && current) {
      triggerNotification(`${current.name} dipindahkan dari "${current.project}" ke "${editForm.project}". Riwayat penempatan tercatat.`);
    } else if (roleChanged && current) {
      triggerNotification(`Jabatan ${current.name} diubah dari "${current.role}" ke "${editForm.role}". Riwayat jabatan tercatat.`);
    } else {
      triggerNotification("Data base manpower berhasil diperbarui!");
    }

    setEditingId(null);
  };

  // Assign payroll ke karyawan yang SUDAH ADA di Database Karyawan.
  // Tidak membuat identitas baru -- hanya menambahkan record payroll yang
  // berelasi 1:1 via id/nik ke tabel employees.
  const handleAssignPayroll = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[Assign Gaji] handleAssignPayroll dipanggil', { selectedEmployeeId, assignRole, assignProject });

    if (!selectedEmployeeId || !selectedEmployee) {
      console.log('[Assign Gaji] BERHENTI: belum pilih karyawan');
      triggerNotification("Pilih karyawan dari Database Karyawan terlebih dahulu!", "error");
      return;
    }
    if (!assignRole || !assignProject) {
      console.log('[Assign Gaji] BERHENTI: jabatan/proyek kosong');
      triggerNotification("Pilih Jabatan dan Proyek terlebih dahulu!", "error");
      return;
    }

    if (!selectedEmployee.employeeType) {
      console.log('[Assign Gaji] BERHENTI: karyawan belum punya employeeType', selectedEmployee);
      triggerNotification("Karyawan ini belum punya Tipe Karyawan & rate gaji. Isi dulu di Database Karyawan.", "error");
      return;
    }
    console.log('[Assign Gaji] Lolos semua validasi, lanjut bikin data...');

    const newItem: Manpower = {
      id: selectedEmployee.id,
      name: selectedEmployee.fullName,
      role: assignRole,
      project: assignProject,
      status: 'Tidak Hadir',
      overtimeHours: 0,
      employeeType: selectedEmployee.employeeType,
      basicSalary: selectedEmployee.basicSalary || 0,
      dailyRate: selectedEmployee.dailyRate || 0,
      overtimeRate: selectedEmployee.overtimeRate || 0,
      allowance: selectedEmployee.allowance || 0,
      standbyRate: selectedEmployee.standbyRate || 0
    };

    // Jabatan & Proyek adalah data employment -> sinkronkan balik ke master
    // Database Karyawan (employees) juga, supaya kedua tabel tetap konsisten.
    setEmployees((prev) => prev.map((emp) => (
      emp.id === selectedEmployee.id ? { ...emp, role: assignRole, project: assignProject } : emp
    )));

    // Buat record genesis di Riwayat Gaji, efektif mulai hari ini (khusus Bulanan -
    // Harian nggak punya "gaji bulanan" tetap, dihitung dari attendance).
    const genesisAmount = selectedEmployee.basicSalary || 0;
    if (genesisAmount > 0) {
      setSalaryHistory((prev) => [
        {
          id: `SAL-${selectedEmployee.id}-${Date.now()}`,
          manpowerId: selectedEmployee.id,
          amount: genesisAmount,
          effectiveFrom: toTodayStr(),
          effectiveTo: null,
          isActive: true,
          reason: 'Gaji awal saat assign ke Basis Data Payroll',
          changedBy: role,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    }

    // Buat record genesis di Riwayat Penempatan Proyek juga - PENTING supaya kalau
    // nanti karyawan ini dipindah proyek lagi, sistem punya "penempatan aktif" yang
    // bisa ditutup dan dicatat sebagai riwayat (tanpa ini, site pertama dia kerja
    // tidak akan pernah tercatat di riwayat). Guard: cuma bikin kalau BELUM ada
    // entri aktif buat kombinasi karyawan+proyek ini - biar nggak numpuk duplikat
    // kalau tombol Assign Gaji kepencet berkali-kali buat orang yang sama.
    const alreadyActivePlacement = projectHistory.some(
      (p) => p.manpowerId === selectedEmployee.id && p.project === assignProject && p.isActive
    );
    const placementEntryId = `PLC-${selectedEmployee.id}-${Date.now()}`;
    if (!alreadyActivePlacement) {
      // CATATAN: dulu di sini penempatan aktif di project LAIN otomatis ditutup
      // (dianggap "pindah"). Sekarang 1 karyawan boleh aktif di banyak project
      // sekaligus, jadi placement project lain TIDAK disentuh sama sekali -
      // "Assign Gaji" ke project baru cuma menambah, bukan memindah.
      setProjectHistory((prev) => [
        {
          id: placementEntryId,
          manpowerId: selectedEmployee.id,
          project: assignProject,
          dateStart: toTodayStr(),
          dateEnd: null,
          isActive: true,
        },
        ...prev,
      ]);
    }

    // Buat record genesis di Riwayat Jabatan juga, dengan alasan yang sama seperti di atas.
    setRoleHistory((prev) => [
      {
        id: `ROL-${selectedEmployee.id}-${Date.now()}`,
        manpowerId: selectedEmployee.id,
        role: assignRole,
        dateStart: toTodayStr(),
        dateEnd: null,
        isActive: true,
      },
      ...prev,
    ]);

    // Langsung masukin ke Absensi hari ini juga (default Tidak Hadir) - biar konek, nggak
    // perlu klik "Tambah Karyawan" lagi di Absensi.
    addToTodayAttendance(newItem);

    // Update tampilan LANGSUNG (responsif), baru kirim ke backend.
    const existingManpower = manpowerList.find((m) => m.id === newItem.id);
    const isStale = !!existingManpower && existingManpower.name !== newItem.name;
    if (isStale) {
      console.warn(`Data Manpower ${newItem.id} basi (nama lama: "${existingManpower!.name}") - disinkronkan ke "${newItem.name}".`);
      setManpowerList((prev) => prev.map((m) => (m.id === newItem.id ? newItem : m)));
    } else {
      setManpowerList((prev) => [newItem, ...prev]);
    }
    resetAssignForm();
    setShowAssignForm(false);
    triggerNotification(`Gaji untuk ${selectedEmployee.fullName} berhasil disimpan!`);

    console.log('[Assign Gaji] Mengirim ke backend /api/manpower...', newItem);
    const payload = {
      employeeId: newItem.id,
      name: newItem.name,
      role: newItem.role,
      project: newItem.project,
      employeeType: newItem.employeeType || null,
      status: newItem.status,
      shift: newItem.shift || null,
      overtimeHours: newItem.overtimeHours,
      dailyRate: newItem.dailyRate || 0,
      standbyRate: newItem.standbyRate || 0,
      basicSalary: newItem.basicSalary || 0,
      allowance: newItem.allowance || 0,
      overtimeRate: newItem.overtimeRate || 0,
    };
    const assignReq = isStale ? api.put(`/api/manpower/${newItem.id}`, payload) : api.post('/api/manpower', payload);
    assignReq.then((res) => {
      console.log('[Assign Gaji] BERHASIL disimpan ke backend:', res);
    }).catch((err) => {
      console.error('[Assign Gaji] GAGAL simpan manpower baru ke backend:', err);
      // Rollback tampilan supaya nggak keliatan "berhasil" padahal nggak kesimpen di database
      if (!isStale) setManpowerList((prev) => prev.filter((m) => m.id !== newItem.id));
      alert(`GAGAL menyimpan payroll ke database: ${err.message}\n\nData TIDAK tersimpan - coba lagi. Kemungkinan ID "${newItem.id}" sudah pernah dipakai sebelumnya (cek Prisma Studio).`);
    });

    // Sync genesis Riwayat Gaji ke backend juga (kalau ada nominal awal).
    if (genesisAmount > 0) {
      api.post('/api/salary-history', {
        entryId: `SAL-${selectedEmployee.id}-${Date.now()}`,
        employeeId: selectedEmployee.id,
        amount: genesisAmount,
        effectiveFrom: toTodayStr(),
        effectiveTo: null,
        isActive: true,
        reason: 'Gaji awal saat assign ke Basis Data Payroll',
        changedBy: role,
        changedAt: new Date().toISOString(),
      }).catch((err) => console.error('Gagal simpan Riwayat Gaji genesis ke backend:', err));
    }

    // Sync genesis Riwayat Penempatan Proyek ke backend (cuma kalau tadi beneran
    // bikin entri baru, dan pakai ID yang SAMA dengan yang disimpan di state lokal).
    console.log('[Assign Gaji] alreadyActivePlacement?', alreadyActivePlacement, '- placementEntryId:', placementEntryId);
    if (!alreadyActivePlacement) {
      console.log('[Assign Gaji] Mengirim Riwayat Penempatan ke backend /api/project-placements...');
      api.post('/api/project-placements', {
        entryId: placementEntryId,
        employeeId: selectedEmployee.id,
        project: assignProject,
        dateStart: toTodayStr(),
        dateEnd: null,
        isActive: true,
      }).then((res) => {
        console.log('[Assign Gaji] BERHASIL simpan Riwayat Penempatan:', res);
      }).catch((err) => {
        console.error('[Assign Gaji] GAGAL simpan Riwayat Penempatan genesis ke backend:', err);
        alert(`GAGAL menyimpan penugasan proyek ke database: ${err.message}`);
      });
    } else {
      console.log('[Assign Gaji] TIDAK mengirim Riwayat Penempatan - dianggap udah ada entri aktif buat proyek ini.');
    }

    // Sync genesis Riwayat Jabatan ke backend.
    api.post('/api/role-history', {
      entryId: `ROL-${selectedEmployee.id}-${Date.now()}`,
      employeeId: selectedEmployee.id,
      role: assignRole,
      dateStart: toTodayStr(),
      dateEnd: null,
      isActive: true,
    }).catch((err) => console.error('Gagal simpan Riwayat Jabatan genesis ke backend:', err));
  };

  // Cuma hapus baris Manpower (data payroll aktif) - data pribadi karyawan
  // di Database Karyawan TETAP ada, sengaja nggak ikut kehapus. Wajib beneran
  // dihapus dari DATABASE juga (bukan cuma dari tampilan) - kalau nggak,
  // baris lama ini bakal muncul lagi begitu halaman di-refresh atau koneksi
  // realtime nyambung ulang, karena fetch manpower berikutnya bakal narik
  // dia balik dari database.
  const handleDelete = async (id: string, name: string) => {
    if (await askConfirm(`Hapus data GAJI ${name} dari payroll?\n\nData pribadi di Database Karyawan tidak akan terhapus.`, { title: 'Hapus Data Gaji', danger: true })) {
      setManpowerList(prev => prev.filter(m => m.id !== id));
      api.delete(`/api/manpower/${id}`).catch((err) => {
        console.error('Gagal hapus data payroll di backend:', err);
        triggerNotification(`Gagal menghapus data payroll ${name} dari database - coba lagi.`, "error");
      });
      triggerNotification(`Data payroll ${name} telah dihapus. Karyawan masih ada di Database Karyawan.`);
    }
  };

  const handleExportCSV = () => {
    try {
      const headers = "ID,Nama,Jabatan,Proyek,Gaji Pokok,Rate Lembur/Jam\n";
      const rows = filteredListForExport().map(row =>
        `${row.id},"${row.name}","${row.role}","${row.project}",${row.basicSalary},${row.overtimeRate}`
      ).join("\n");

      const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `BASE_DATA_MANPOWER_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      triggerNotification("Berhasil mengekspor base data ke format Excel/CSV!");
    } catch (e) {
      triggerNotification("Gagal ekspor data.", "error");
    }
  };

  // Gabungkan (JOIN) setiap record payroll dengan data master di employees.
  // Nama/ID/Role/Project SELALU diambil dari employees kalau ada -- bukan
  // dari copy statis di Manpower -- supaya tidak ada dua sumber kebenaran.
  const joinedList = manpowerList.map((m) => {
    const emp = employees.find((e) => e.id === m.id);
    return {
      ...m,
      name: emp?.fullName ?? m.name,
      role: emp?.role ?? m.role,
      project: emp?.project ?? m.project,
      nik: emp?.nik,
    };
  });

  function filteredListForExport() {
    return joinedList.filter(m => {
      const matchesSearch =
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.role.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesProject = projectFilter === "Semua" || m.project === projectFilter;
      return matchesSearch && matchesProject;
    });
  }

  // Filtered List (sudah di-join dengan employees)
  const filteredList = filteredListForExport();

  // Calculate Metrics
  const totalHeadcount = filteredList.length;
  // Rate yang BERLAKU hari ini di project baris itu (Gaji & Posisi project ->
  // Default -> master), sama persis yang dipakai Absensi. Dulu tabel ini baca
  // rate master m.basicSalary/m.dailyRate dll, jadi perubahan di Gaji &
  // Posisi project nggak keliatan di sini.
  const effectiveRate = (m: Manpower) => {
    const emp = employees.find((e) => e.id === m.id);
    const today = todayLocal();
    if ((emp?.employeeType || m.employeeType) === 'Bulanan') {
      const r = resolveBulananRate(emp, salaryHistory, m.id, today.slice(0, 7), m.project);
      return { basicSalary: r.amount, dailyRate: 0, overtimeRate: r.overtimeRate, allowance: r.allowance, standbyRate: r.standbyRate };
    }
    const r = resolveHarianRate(emp, rateHistory, m.id, today, m.project);
    return { basicSalary: 0, dailyRate: r.dailyRate, overtimeRate: r.overtimeRate, allowance: r.allowance, standbyRate: r.standbyRate };
  };

  const totalBaseSalary = filteredList.reduce((acc, curr) => acc + effectiveRate(curr).basicSalary, 0);
  const avgOvertimeRate = filteredList.length > 0
    ? Math.round(filteredList.reduce((acc, curr) => acc + (curr.overtimeRate || 0), 0) / filteredList.length)
    : 0;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className={cn(
          "fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border text-xs font-bold flex items-center space-x-2 animate-bounce transition-all",
          notification.type === 'success'
            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
            : "bg-rose-50 border-rose-200 text-rose-800"
        )}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
          <span>{notification.text}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{totalHeadcount} Karyawan</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Gaji Pokok</p>
            <h3 className="text-lg font-bold text-slate-900">{formatIDR(totalBaseSalary)}</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Rata-rata Rate Overtime</p>
            <h3 className="text-lg font-bold text-slate-900">{formatIDR(avgOvertimeRate)} /jam</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Belum Punya Gaji</p>
            <h3 className="text-lg font-bold text-slate-900">{unassignedEmployees.length} Karyawan</h3>
          </div>
        </div>
      </div>

      {/* Main Database Table Container */}
      <Card>
        {/* Card Header Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
          <div>
            <CardTitle className="mb-0">Base Data Keuangan & Payroll Manpower</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Database & Financial Variables</span>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleExportCSV}
              className="flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              Export CSV
            </button>
            <button
              onClick={() => setShowAssignForm(!showAssignForm)}
              className="flex items-center px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors gap-1 shadow-sm"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Atur Gaji
            </button>
          </div>
        </div>

        {/* Search, Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4">
          {/* Search Box */}
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari berdasarkan nama, ID, jabatan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-semibold"
            />
          </div>

          {/* Project Filter */}
          <div className="flex items-center space-x-1.5 w-full sm:w-auto justify-end">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
            >
              <option value="Semua">Semua Lokasi Proyek</option>
              {availableProjects.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ATUR GAJI: pilih dari Database Karyawan yang belum punya payroll */}
        {showAssignForm && (
          <form onSubmit={handleAssignPayroll} className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 space-y-3 text-xs font-semibold">
            <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-2 mb-2">
              Atur Gaji Karyawan (dari Database Karyawan)
            </h4>

            {!selectedEmployee ? (
              <div>
                <label className="block text-[10px] uppercase text-slate-500 mb-1">
                  Cari & Pilih Karyawan ({unassignedEmployees.length} belum punya gaji)
                </label>
                <div className="relative mb-2">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari nama atau NIK..."
                    value={employeeSearchQuery}
                    onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                    className="pl-9 pr-3 py-2 w-full bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <ul className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                  {filteredUnassigned.map((emp) => (
                    <li key={emp.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeId(emp.id)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors flex items-center justify-between"
                      >
                        <span>
                          <span className="font-bold text-slate-800 block">{emp.fullName}</span>
                          <span className="text-[10px] text-slate-400">{emp.id} · {emp.nik}</span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </li>
                  ))}
                  {filteredUnassigned.length === 0 && (
                    <li className="text-center py-4 text-[10px] text-slate-400">
                      {unassignedEmployees.length === 0
                        ? "Semua karyawan di Database Karyawan sudah punya data gaji."
                        : "Tidak ada karyawan yang cocok dengan pencarian."}
                    </li>
                  )}
                </ul>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                  <div>
                    <span className="font-bold text-slate-800 block">{selectedEmployee.fullName}</span>
                    <span className="text-[10px] text-slate-500">
                      {selectedEmployee.id} · {selectedEmployee.nik}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEmployeeId(null)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Ganti karyawan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Jabatan</label>
                    <select
                      required
                      value={assignRole}
                      onChange={(e) => setAssignRole(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold cursor-pointer"
                    >
                      {availableRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Proyek</label>
                    <select
                      required
                      value={assignProject}
                      onChange={(e) => setAssignProject(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold cursor-pointer"
                    >
                      {availableProjects.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase text-slate-500 font-bold block mb-2">Rate Payroll (dari Database Karyawan)</span>
                  {!selectedEmployee.employeeType ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-700">
                      ⚠️ Karyawan ini belum punya Tipe Karyawan & rate gaji di Database Karyawan. Buka <span className="font-bold">Database Karyawan → Edit</span> dulu buat isi Tipe (Harian/Bulanan) dan rate-nya, baru assign gaji di sini.
                    </div>
                  ) : selectedEmployee.employeeType === 'Bulanan' ? (
                    <div>
                      <span className="text-[10px] text-slate-400">Gaji Pokok / Bulan</span>
                      <div className="text-sm font-bold text-slate-800">Rp {(selectedEmployee.basicSalary || 0).toLocaleString('id-ID')}</div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400">Gaji Harian (Full Day)</span>
                        <div className="text-sm font-bold text-slate-800">Rp {(selectedEmployee.dailyRate || 0).toLocaleString('id-ID')}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Rate Standby</span>
                        <div className="text-sm font-bold text-slate-800">Rp {(selectedEmployee.standbyRate || 0).toLocaleString('id-ID')}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Rate Overtime / 0.5 Jam</span>
                        <div className="text-sm font-bold text-slate-800">Rp {(selectedEmployee.overtimeRate || 0).toLocaleString('id-ID')}</div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Allowance</span>
                        <div className="text-sm font-bold text-slate-800">Rp {(selectedEmployee.allowance || 0).toLocaleString('id-ID')}</div>
                      </div>
                    </div>
                  )}
                  <span className="text-[9px] text-slate-400 block mt-2">
                    Mau ubah nominalnya? Ubah langsung di <span className="font-bold">Database Karyawan</span> - rate udah nggak bisa diedit dari sini lagi.
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  resetAssignForm();
                  setShowAssignForm(false);
                }}
                className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!selectedEmployee}
                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors font-bold"
              >
                Simpan Gaji
              </button>
            </div>

            {unassignedEmployees.length === 0 && !selectedEmployee && (
              <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-1">
                <AlertCircle className="w-3 h-3" />
                Tambah karyawan baru dulu lewat menu Database Karyawan.
              </p>
            )}
          </form>
        )}

        {/* Master Data Table */}
        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Karyawan (ID)</th>
                <th className="py-3 px-4">Role & Proyek</th>
                <th className="py-3 px-4 text-right">Gaji Pokok (Bulanan)</th>
                <th className="py-3 px-4 text-right">Rate Hadir (Harian)</th>
                <th className="py-3 px-4 text-right">Rate Lembur / Jam</th>
                <th className="py-3 px-4 text-right">Tunjangan</th>
                <th className="py-3 px-4 text-right">Rate Standby</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {filteredList.map((m) => {
                const isEditing = editingId === m.id;

                return (
                  <tr key={m.id} className={cn("hover:bg-slate-50/50 transition-colors", isEditing && "bg-blue-50/20")}>
                    <td className="py-3 px-4">
                      {/* Nama & NIK ditarik langsung dari Database Karyawan (join by id) */}
                      <div className="font-bold text-slate-800"><button onClick={() => setEmployeeDetailTarget(m.id)} className="hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{m.name}</button></div>
                      <span className="text-[9px] font-mono font-semibold text-slate-400">
                        {m.id}{m.nik ? ` · ${m.nik}` : ""}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="space-y-1">
                          <select
                            value={editForm.role}
                            onChange={(e) => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                            className="bg-white border border-slate-200 text-xs p-1 rounded font-bold focus:outline-none"
                          >
                            <option value="" disabled>Pilih Role</option>
                            {availableRoles.map(r => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                          <select
                            value={editForm.project}
                            onChange={(e) => setEditForm(prev => ({ ...prev, project: e.target.value }))}
                            className="bg-white border border-slate-200 text-[10px] p-1 rounded font-semibold focus:outline-none block w-full mt-1"
                          >
                            <option value="" disabled>Pilih Proyek</option>
                            {availableProjects.map(p => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <span className="text-slate-700 block font-semibold">{m.role}</span>
                          <span className="text-[10px] text-slate-400 block font-bold uppercase">{m.project}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {(() => {
                        const amount = effectiveRate(m).basicSalary;
                        return (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-bold text-slate-800 font-mono">{formatIDR(amount)}</span>
                            <button
                              onClick={() => openRiwayatGaji(m.id)}
                              className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                            >
                              <History className="w-2.5 h-2.5" /> Riwayat Gaji
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-purple-700">
                      <span>{effectiveRate(m).dailyRate ? formatIDR(effectiveRate(m).dailyRate) : '-'}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-blue-600">
                      <span>{formatIDR(effectiveRate(m).overtimeRate)}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-purple-600">
                      <span>{formatIDR(effectiveRate(m).allowance)}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-amber-600">
                      <span>{formatIDR(effectiveRate(m).standbyRate)}</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isEditing ? (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => handleSaveEdit(m.id)}
                            className="p-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded transition-colors"
                            title="Simpan Perubahan"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => handleStartEdit(m)}
                            className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors"
                            title="Edit Data Keuangan"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(m.id, m.name)}
                            className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors"
                            title="Hapus Data Gaji (bukan hapus karyawan)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400 text-xs">
                    Belum ada data payroll. Klik "Atur Gaji" untuk menambahkan dari Database Karyawan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
          <span>Menampilkan {filteredList.length} dari {manpowerList.length} karyawan</span>
          <span>Database Terkoneksi</span>
        </div>
      </Card>

      {/* ================= MODAL: RIWAYAT GAJI (Salary History) ================= */}
      {riwayatGajiId && (() => {
        const emp = manpowerList.find((m) => m.id === riwayatGajiId);
        const active = getActiveSalaryEntry(riwayatGajiId);
        const history = getSalaryHistoryFor(riwayatGajiId);
        return (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[88vh] overflow-y-auto shadow-xl flex flex-col">
              <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100 shrink-0">
                <div>
                  <h2 className="font-bold text-base text-slate-800 flex items-center gap-2">
                    <History className="w-4 h-4 text-blue-600" />
                    Riwayat Gaji &middot; {emp?.name}
                  </h2>
                  <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{riwayatGajiId}</span>
                </div>
                <button
                  onClick={() => setRiwayatGajiId(null)}
                  className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Gaji aktif saat ini */}
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">Gaji Aktif Saat Ini</span>
                    <span className="text-xl font-bold text-emerald-800">{formatIDR(active?.amount || 0)}</span>
                    <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                      Berlaku sejak {active?.effectiveFrom || '-'}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setShowUbahGajiForm((v) => !v);
                      setUbahGajiError("");
                      setUbahGajiForm({ amount: "", effectiveFrom: toTodayStr(), reason: "" });
                    }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm shrink-0"
                  >
                    {showUbahGajiForm ? 'Batal' : 'Ubah Gaji'}
                  </button>
                </div>

                {/* Form Ubah Gaji */}
                {showUbahGajiForm && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Form Ubah Gaji</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nominal Gaji Baru (Rp)</label>
                        <CurrencyInput
                          placeholder="Contoh: 5500000"
                          className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          value={ubahGajiForm.amount}
                          onChange={(v) => setUbahGajiForm((f) => ({ ...f, amount: v }))}
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tanggal Mulai Berlaku</label>
                        <input
                          type="date"
                          value={ubahGajiForm.effectiveFrom}
                          onChange={(e) => setUbahGajiForm((f) => ({ ...f, effectiveFrom: e.target.value }))}
                          className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Alasan Perubahan (Opsional)</label>
                      <textarea
                        value={ubahGajiForm.reason}
                        onChange={(e) => setUbahGajiForm((f) => ({ ...f, reason: e.target.value }))}
                        rows={2}
                        placeholder="Mis. kenaikan gaji tahunan, promosi jabatan, penyesuaian UMR..."
                        className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                      />
                    </div>
                    {ubahGajiError && (
                      <div className="flex items-center gap-1.5 text-[11px] text-rose-600 font-bold bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {ubahGajiError}
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        onClick={handleSubmitUbahGaji}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
                      >
                        Simpan Gaji Baru
                      </button>
                    </div>
                  </div>
                )}

                {/* Tabel riwayat */}
                <div>
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Riwayat Lengkap (Terbaru &rarr; Terlama)</h3>
                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2.5 px-3">Nominal</th>
                          <th className="py-2.5 px-3">Periode Berlaku</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                          <th className="py-2.5 px-3">Alasan</th>
                          <th className="py-2.5 px-3">Diubah Oleh</th>
                        </tr>
                      </thead>
                      <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                        {history.length === 0 ? (
                          <tr><td colSpan={5} className="py-6 text-center text-slate-400">Belum ada riwayat gaji.</td></tr>
                        ) : (
                          history.map((h) => (
                            <tr key={h.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-2.5 px-3 font-bold text-slate-800 font-mono">{formatIDR(h.amount)}</td>
                              <td className="py-2.5 px-3 text-slate-600 font-mono">
                                {h.effectiveFrom} &rarr; {h.effectiveTo || 'sekarang'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[9px] font-bold",
                                  h.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                                )}>
                                  {h.isActive ? 'Aktif' : 'Tidak Aktif'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">{h.reason || '-'}</td>
                              <td className="py-2.5 px-3">
                                <span className="text-slate-700 font-bold block">{h.changedBy}</span>
                                <span className="text-[9px] text-slate-400 flex items-center gap-1">
                                  <Clock className="w-2.5 h-2.5" /> {new Date(h.changedAt).toLocaleString('id-ID')}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl shrink-0">
                <button
                  onClick={() => setRiwayatGajiId(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}