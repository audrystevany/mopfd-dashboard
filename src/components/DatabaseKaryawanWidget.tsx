import React, { useState } from "react";
import { Plus, Search, Edit2, Trash2, X, Eye, ShieldAlert, HeartPulse } from "lucide-react";
import { Card, CardTitle } from "./Card";
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from "../store";
import { cn } from "../lib/utils";
import { api } from "../lib/api";
import { Role, Employee, Manpower, WarningLetter, ProjectPlacementEntry, RoleHistoryEntry, FitToWorkEntry } from "../types";
import { FIT_TO_WORK_ITEM_LABELS } from "./FittoWorkWidget";

interface DatabaseKaryawanWidgetProps {
  role?: Role;
}

export default function DatabaseKaryawanWidget({
  role = "HR & Payroll Mgr",
}: DatabaseKaryawanWidgetProps) {
  // Sebelumnya pakai useState lokal -> sekarang ambil dari AppContext supaya
  // data yang ditambah di sini otomatis kelihatan juga di BaseDataManpowerWidget
  // (dan di widget lain mana pun yang baca employees/manpowerList).
  // warningLetters ditarik juga supaya status SP/Blacklist bisa ditampilkan
  // langsung di sini (data konek, bukan diketik ulang manual). projectHistory &
  // roleHistory = riwayat penempatan proyek & jabatan resmi (dicatat otomatis
  // tiap kali karyawan pindah proyek/jabatan di Basis Data Payroll).
  // fitToWorkRecords = hasil checklist Fit to Work terakhir per karyawan.
  const { employees, setEmployees, setManpowerList, manpowerList, warningLetters, projectHistory, roleHistory, fitToWorkRecords, salaryHistory, setSalaryHistory, rateHistory, setRateHistory, setEmployeeDetailTarget } = useAppContext();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  // null = mode Tambah (bikin baru), diisi id = mode Edit (ubah yang udah ada)
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);

  // State form - CUMA data pribadi & kontak. Jabatan/Proyek/Gaji diisi belakangan
  // di Basis Data Payroll (Kelola Base Data) lewat form "Assign Gaji", supaya
  // orangnya sama (connect by ID/nama), tapi datanya kesimpen terpisah.
  // Yang WAJIB cuma NIK, Nama, No. HP, & Tanggal Lahir - sisanya opsional.
  const [form, setForm] = useState({
    nik: "",
    fullName: "",
    birthDate: "",
    phone: "",
    email: "",
    address: "",
    emergencyContactPhone: "",
    employeeType: "" as "" | "Harian" | "Bulanan",
    basicSalary: "",
    dailyRate: "",
    standbyRate: "",
    overtimeRate: "",
    allowance: "",
  });

  const resetForm = () => {
    setForm({
      nik: "",
      fullName: "",
      birthDate: "",
      phone: "",
      email: "",
      address: "",
      emergencyContactPhone: "",
      employeeType: "",
      basicSalary: "",
      dailyRate: "",
      standbyRate: "",
      overtimeRate: "",
      allowance: "",
    });
  };

  // Buka form dalam mode EDIT - isi semua field dari data karyawan yang udah ada
  const handleStartEdit = (emp: Employee) => {
    setEditingEmployeeId(emp.id);
    setForm({
      nik: emp.nik,
      fullName: emp.fullName,
      birthDate: emp.birthDate,
      phone: emp.phone,
      email: emp.email || "",
      address: emp.address || "",
      emergencyContactPhone: emp.emergencyContactPhone || "",
      employeeType: emp.employeeType || "",
      basicSalary: emp.basicSalary ? String(emp.basicSalary) : "",
      dailyRate: emp.dailyRate ? String(emp.dailyRate) : "",
      standbyRate: emp.standbyRate ? String(emp.standbyRate) : "",
      overtimeRate: emp.overtimeRate ? String(emp.overtimeRate) : "",
      allowance: emp.allowance ? String(emp.allowance) : "",
    });
    setShowForm(true);
  };

  const handleSubmit = () => {
    if (!form.nik || !form.fullName || !form.phone || !form.birthDate) {
      alert("Lengkapi Nama, NIK, No. HP, dan Tanggal Lahir terlebih dahulu (wajib diisi).");
      return;
    }

    const payrollFields = {
      employeeType: form.employeeType || undefined,
      basicSalary: form.basicSalary ? parseInt(form.basicSalary) : undefined,
      dailyRate: form.dailyRate ? parseInt(form.dailyRate) : undefined,
      standbyRate: form.standbyRate ? parseInt(form.standbyRate) : undefined,
      overtimeRate: form.overtimeRate ? parseInt(form.overtimeRate) : undefined,
      allowance: form.allowance ? parseInt(form.allowance) : undefined,
    };

    // ===== MODE EDIT: update karyawan yang udah ada =====
    if (editingEmployeeId) {
      const currentEmp = employees.find((e) => e.id === editingEmployeeId);
      const newBasicSalary = payrollFields.basicSalary;
      const salaryChanged = form.employeeType === 'Bulanan' && newBasicSalary && newBasicSalary !== currentEmp?.basicSalary;

      const updated: Partial<Employee> = {
        nik: form.nik,
        fullName: form.fullName,
        birthDate: form.birthDate,
        phone: form.phone,
        email: form.email,
        address: form.address,
        emergencyContactPhone: form.emergencyContactPhone,
        ...payrollFields,
      };
      setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, ...updated } : e)));
      // Rate juga dipakai sebagai "cache tampilan" di Manpower (Basis Data Payroll) -
      // sinkronkan biar nggak ketinggalan begitu master-nya diedit.
      setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, ...payrollFields } : m)));

      // Gaji Pokok berubah -> JANGAN ditimpa gitu aja. Tutup entri Riwayat Gaji
      // yang lagi aktif (kalau ada), lalu buka entri baru efektif mulai hari ini.
      // Gaji periode-periode sebelumnya TETAP ada di Riwayat Gaji, nggak kehapus.
      if (salaryChanged) {
        const today = new Date().toISOString().slice(0, 10);
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const activeEntry = salaryHistory.find((s) => s.manpowerId === editingEmployeeId && s.isActive);
        setSalaryHistory((prev) => [
          {
            id: `SAL-${editingEmployeeId}-${Date.now()}`,
            manpowerId: editingEmployeeId,
            amount: newBasicSalary!,
            effectiveFrom: today,
            effectiveTo: null,
            isActive: true,
            reason: 'Perubahan gaji pokok via Database Karyawan',
            changedBy: role,
            changedAt: new Date().toISOString(),
          },
          ...prev.map((s) =>
            s.manpowerId === editingEmployeeId && s.isActive
              ? { ...s, isActive: false, effectiveTo: yesterday }
              : s
          ),
        ]);
        if (activeEntry) {
          api.put(`/api/salary-history/${activeEntry.id}`, { isActive: false, effectiveTo: yesterday }).catch((err) => console.error('Gagal tutup Riwayat Gaji lama:', err));
        }
        api.post('/api/salary-history', {
          entryId: `SAL-${editingEmployeeId}-${Date.now()}`,
          employeeId: editingEmployeeId,
          amount: newBasicSalary,
          effectiveFrom: today,
          effectiveTo: null,
          isActive: true,
          reason: 'Perubahan gaji pokok via Database Karyawan',
          changedBy: role,
          changedAt: new Date().toISOString(),
        }).catch((err) => console.error('Gagal simpan Riwayat Gaji baru:', err));
      }

      // Rate Harian (Gaji Harian/Standby/Overtime/Allowance) berubah -> sama kayak
      // Gaji Pokok, JANGAN ditimpa gitu aja. Tutup bundel rate lama, buka bundel
      // baru efektif mulai hari ini. Hari-hari yang UDAH LEWAT bakal tetap kepakein
      // rate dari bundel yang berlaku SAAT ITU (dibaca dari Riwayat Rate ini),
      // bukan rate master yang sekarang.
      const rateChanged = form.employeeType === 'Harian' && currentEmp && (
        payrollFields.dailyRate !== currentEmp.dailyRate ||
        payrollFields.standbyRate !== currentEmp.standbyRate ||
        payrollFields.overtimeRate !== currentEmp.overtimeRate ||
        payrollFields.allowance !== currentEmp.allowance
      );
      if (rateChanged) {
        const today = new Date().toISOString().slice(0, 10);
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const activeRateEntry = rateHistory.find((r) => r.manpowerId === editingEmployeeId && r.isActive);
        const newEntryId = `RATE-${editingEmployeeId}-${Date.now()}`;
        setRateHistory((prev) => [
          {
            id: newEntryId,
            manpowerId: editingEmployeeId,
            dailyRate: payrollFields.dailyRate || 0,
            standbyRate: payrollFields.standbyRate || 0,
            overtimeRate: payrollFields.overtimeRate || 0,
            allowance: payrollFields.allowance || 0,
            effectiveFrom: today,
            effectiveTo: null,
            isActive: true,
            changedBy: role,
            changedAt: new Date().toISOString(),
          },
          ...prev.map((r) =>
            r.manpowerId === editingEmployeeId && r.isActive
              ? { ...r, isActive: false, effectiveTo: yesterday }
              : r
          ),
        ]);
        if (activeRateEntry) {
          api.put(`/api/rate-history/${activeRateEntry.id}`, { isActive: false, effectiveTo: yesterday }).catch((err) => console.error('Gagal tutup Riwayat Rate lama:', err));
        }
        api.post('/api/rate-history', {
          entryId: newEntryId,
          employeeId: editingEmployeeId,
          dailyRate: payrollFields.dailyRate || 0,
          standbyRate: payrollFields.standbyRate || 0,
          overtimeRate: payrollFields.overtimeRate || 0,
          allowance: payrollFields.allowance || 0,
          effectiveFrom: today,
          effectiveTo: null,
          isActive: true,
          changedBy: role,
          changedAt: new Date().toISOString(),
        }).catch((err) => console.error('Gagal simpan Riwayat Rate baru:', err));
      }

      api.put(`/api/employees/${editingEmployeeId}`, {
        nik: updated.nik,
        fullName: updated.fullName,
        birthDate: updated.birthDate,
        phone: updated.phone,
        email: updated.email || null,
        address: updated.address || null,
        emergencyContactPhone: updated.emergencyContactPhone || null,
        employeeType: updated.employeeType || null,
        basicSalary: updated.basicSalary ?? null,
        dailyRate: updated.dailyRate ?? null,
        standbyRate: updated.standbyRate ?? null,
        overtimeRate: updated.overtimeRate ?? null,
        allowance: updated.allowance ?? null,
      }).catch((err) => {
        console.error('Gagal update karyawan ke backend:', err);
        alert(`Gagal menyimpan perubahan ke database: ${err.message}\n\nCoba ulangi lagi.`);
      });

      resetForm();
      setEditingEmployeeId(null);
      setShowForm(false);
      return;
    }

    // ===== MODE TAMBAH: bikin karyawan baru =====
    // ID di-generate dari angka TERTINGGI yang beneran ada di daftar, bukan dari
    // jumlah baris (employees.length). Pakai length rawan tabrakan - misal ada
    // yang kehapus atau data dari backend nggak pas sama urutan render, ID baru
    // bisa "nabrak" ID yang udah kepakai di database (unique constraint error).
    const maxNum = employees.reduce((max, e) => {
      const match = e.id.match(/^EMP-(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    const nextId = `EMP-${String(maxNum + 1).padStart(3, "0")}`;

    const newEmployee: Employee = {
      id: nextId,
      nik: form.nik,
      fullName: form.fullName,
      birthDate: form.birthDate,
      phone: form.phone,
      email: form.email,
      address: form.address,
      emergencyContactPhone: form.emergencyContactPhone,
      ...payrollFields,
    };

    // Cukup simpan data pribadi + master rate payroll di sini. Jabatan/Proyek
    // TIDAK dibuat di sini lagi - itu diisi terpisah di Basis Data Payroll
    // ("Kelola Base Data" -> "Assign Gaji"), supaya alurnya jelas: identitas
    // & rate gaji di sini, penempatan proyek baru diisi belakangan, tapi
    // tetap terhubung ke orang yang sama lewat ID yang sama. Rate GAJI
    // (Gaji Harian/Standby/Overtime/Allowance) HANYA bisa diedit dari sini -
    // nggak bisa lagi diubah dari Atur Gaji maupun dari Project manapun.
    // Update tampilan LANGSUNG (biar responsif, nggak nunggu network), lalu
    // kirim ke backend supaya beneran kesimpen ke database - kalau nggak,
    // data ini bakal ilang lagi begitu halaman di-refresh.
    setEmployees((prev) => [newEmployee, ...prev]);
    resetForm();
    setShowForm(false);

    // Karyawan Bulanan baru dengan Gaji Pokok -> langsung catat sebagai entri
    // pertama di Riwayat Gaji juga, biar histori-nya lengkap dari awal.
    if (newEmployee.employeeType === 'Bulanan' && newEmployee.basicSalary) {
      const today = new Date().toISOString().slice(0, 10);
      setSalaryHistory((prev) => [
        {
          id: `SAL-${newEmployee.id}-${Date.now()}`,
          manpowerId: newEmployee.id,
          amount: newEmployee.basicSalary!,
          effectiveFrom: today,
          effectiveTo: null,
          isActive: true,
          reason: 'Gaji awal saat karyawan didaftarkan',
          changedBy: role,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      api.post('/api/salary-history', {
        entryId: `SAL-${newEmployee.id}-${Date.now()}`,
        employeeId: newEmployee.id,
        amount: newEmployee.basicSalary,
        effectiveFrom: today,
        effectiveTo: null,
        isActive: true,
        reason: 'Gaji awal saat karyawan didaftarkan',
        changedBy: role,
        changedAt: new Date().toISOString(),
      }).catch((err) => console.error('Gagal simpan Riwayat Gaji genesis:', err));
    }

    // Karyawan Harian baru dengan rate -> langsung catat sebagai bundel pertama
    // di Riwayat Rate juga, biar histori-nya lengkap dari awal.
    if (newEmployee.employeeType === 'Harian' && (newEmployee.dailyRate || newEmployee.standbyRate || newEmployee.overtimeRate || newEmployee.allowance)) {
      const today = new Date().toISOString().slice(0, 10);
      const genesisRateId = `RATE-${newEmployee.id}-${Date.now()}`;
      setRateHistory((prev) => [
        {
          id: genesisRateId,
          manpowerId: newEmployee.id,
          dailyRate: newEmployee.dailyRate || 0,
          standbyRate: newEmployee.standbyRate || 0,
          overtimeRate: newEmployee.overtimeRate || 0,
          allowance: newEmployee.allowance || 0,
          effectiveFrom: today,
          effectiveTo: null,
          isActive: true,
          changedBy: role,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      api.post('/api/rate-history', {
        entryId: genesisRateId,
        employeeId: newEmployee.id,
        dailyRate: newEmployee.dailyRate || 0,
        standbyRate: newEmployee.standbyRate || 0,
        overtimeRate: newEmployee.overtimeRate || 0,
        allowance: newEmployee.allowance || 0,
        effectiveFrom: today,
        effectiveTo: null,
        isActive: true,
        changedBy: role,
        changedAt: new Date().toISOString(),
      }).catch((err) => console.error('Gagal simpan Riwayat Rate genesis:', err));
    }

    api.post('/api/employees', {
      employeeId: newEmployee.id,
      nik: newEmployee.nik,
      fullName: newEmployee.fullName,
      birthDate: newEmployee.birthDate,
      phone: newEmployee.phone,
      email: newEmployee.email || null,
      address: newEmployee.address || null,
      emergencyContactPhone: newEmployee.emergencyContactPhone || null,
      employeeType: newEmployee.employeeType || null,
      basicSalary: newEmployee.basicSalary ?? null,
      dailyRate: newEmployee.dailyRate ?? null,
      standbyRate: newEmployee.standbyRate ?? null,
      overtimeRate: newEmployee.overtimeRate ?? null,
      allowance: newEmployee.allowance ?? null,
    }).catch((err) => {
      console.error('Gagal simpan karyawan baru ke backend:', err);
      // Rollback tampilan supaya nggak keliatan "berhasil" padahal nggak kesimpen
      setEmployees((prev) => prev.filter((e) => e.id !== newEmployee.id));
      alert(`Gagal menyimpan ke database: ${err.message}\n\nData TIDAK tersimpan. Coba periksa NIK/ID tidak duplikat, lalu ulangi.`);
    });
  };

  const handleDelete = (id: string) => {
    if (confirm("Hapus data karyawan beserta data finansialnya?")) {
      // Hapus dari kedua context supaya tidak nyangkut di BaseDataManpowerWidget
      setEmployees((prev) => prev.filter((e) => e.id !== id));
      setManpowerList((prev) => prev.filter((m) => m.id !== id));

      api.delete(`/api/employees/${id}`).catch((err) => {
        console.error('Gagal hapus karyawan di backend:', err);
        alert(`Gagal menghapus dari database: ${err.message}\n\nData mungkin muncul lagi kalau di-refresh.`);
      });
    }
  };

  const filtered = employees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(search.toLowerCase()) ||
      e.nik.includes(search)
  );

  // ------------------------------------------------------------------
  // Panel Detail Karyawan (SP/Blacklist + riwayat proyek), semua ditarik
  // otomatis dari data yang sudah ada -- tidak ada input manual baru.
  // ------------------------------------------------------------------
  // Klik nama/ikon detail buka modal detail karyawan global (lewat context, dirender di App.tsx)

  // Surat Peringatan/Blacklist ke-relasi ke Employee. Data lama (seed) kadang
  // ID-nya beda skema (EMP-xxx vs MP-xxx), jadi cocokkan juga lewat nama
  // sebagai fallback supaya tetap konek walau ID tidak persis sama.
  const matchesEmployee = (letter: WarningLetter, emp: Employee) =>
    letter.manpowerId === emp.id ||
    letter.manpowerName.trim().toLowerCase() === emp.fullName.trim().toLowerCase();

  const SP_SEVERITY: Record<string, number> = { "SP 1": 1, "SP 2": 2, "SP 3": 3, "Blacklist": 4 };

  // Status disiplin AKTIF tertinggi milik karyawan ini (Blacklist > SP3 > SP2 > SP1), atau null kalau bersih
  const getActiveStatus = (emp: Employee): WarningLetter | null => {
    const active = warningLetters.filter((l) => l.status === "Aktif" && matchesEmployee(l, emp));
    if (active.length === 0) return null;
    return [...active].sort((a, b) => (SP_SEVERITY[b.type] ?? 0) - (SP_SEVERITY[a.type] ?? 0))[0];
  };

  // Seluruh riwayat SP/Blacklist karyawan ini (aktif maupun sudah selesai/batal), terbaru duluan
  const getWarningHistory = (emp: Employee): WarningLetter[] =>
    warningLetters
      .filter((l) => matchesEmployee(l, emp))
      .sort((a, b) => b.dateIssued.localeCompare(a.dateIssued));

  // Riwayat penempatan proyek RESMI (tercatat otomatis tiap kali karyawan pindah
  // proyek di Basis Data Payroll) - terbaru duluan.
  const getPlacementHistory = (emp: Employee): ProjectPlacementEntry[] =>
    projectHistory
      .filter((p) => p.manpowerId === emp.id)
      .sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  const getActivePlacement = (emp: Employee): ProjectPlacementEntry | null =>
    projectHistory.find((p) => p.manpowerId === emp.id && p.isActive) || null;

  // Tanggal terakhir kerja di proyek SEBELUMNYA (penempatan terakhir yang sudah ditutup)
  const getLastPreviousWorkDate = (emp: Employee): { project: string; dateEnd: string } | null => {
    const closed = getPlacementHistory(emp).filter((p) => !p.isActive && p.dateEnd);
    if (closed.length === 0) return null;
    const latest = closed[0];
    return { project: latest.project, dateEnd: latest.dateEnd as string };
  };

  // Riwayat jabatan RESMI (tercatat otomatis tiap kali jabatan karyawan diubah di
  // Basis Data Payroll) - terbaru duluan.
  const getRoleHistory = (emp: Employee): RoleHistoryEntry[] =>
    roleHistory
      .filter((r) => r.manpowerId === emp.id)
      .sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  const getActiveRole = (emp: Employee): RoleHistoryEntry | null =>
    roleHistory.find((r) => r.manpowerId === emp.id && r.isActive) || null;

  // Fit to Work dicatat pakai ID dari manpowerList (Basis Data Payroll), yang kadang
  // beda skema dari ID Employee (data lama). Cocokkan dulu ke manpowerList (by id atau
  // nama), baru cari hasil checklist terbarunya.
  const resolveManpowerId = (emp: Employee): string | null => {
    const direct = manpowerList.find((m) => m.id === emp.id);
    if (direct) return direct.id;
    const byName = manpowerList.find((m) => m.name.trim().toLowerCase() === emp.fullName.trim().toLowerCase());
    return byName ? byName.id : null;
  };

  const getLatestFitToWork = (emp: Employee): FitToWorkEntry | null => {
    const mpId = resolveManpowerId(emp);
    if (!mpId) return null;
    const records = fitToWorkRecords.filter((r) => r.manpowerId === mpId).sort((a, b) => b.date.localeCompare(a.date));
    return records[0] || null;
  };

  const statusBadgeClass = (type: string) =>
    cn(
      "text-[10px] px-2 py-0.5 rounded font-bold uppercase",
      type === "SP 1" && "bg-amber-100 text-amber-700 border border-amber-200",
      type === "SP 2" && "bg-orange-100 text-orange-700 border border-orange-200",
      type === "SP 3" && "bg-rose-100 text-rose-700 border border-rose-200",
      type === "Blacklist" && "bg-slate-900 text-white border border-slate-900"
    );

  // Warna 1 baris PENUH di tabel utama, ngikutin status SP/Blacklist karyawan itu.
  // Kalau bersih (tidak ada SP aktif), baris tetap putih/default.
  const rowBgClass = (type?: string) =>
    cn(
      type === "SP 1" && "bg-amber-50",
      type === "SP 2" && "bg-orange-50",
      type === "SP 3" && "bg-rose-50",
      type === "Blacklist" && "bg-slate-200"
    );

  return (
    <Card>
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="mb-0">Database Karyawan</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Data Terpusat</span>
        </div>
        <button
          onClick={() => { setEditingEmployeeId(null); resetForm(); setShowForm(true); }}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Karyawan
        </button>
      </div>

      <div className="relative w-full sm:max-w-xs mb-4">
        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama / NIK..."
          className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
        />
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">No KTP</th>
              <th className="py-3 px-4">Nama Lengkap</th>
              <th className="py-3 px-4">Tanggal Lahir</th>
              <th className="py-3 px-4">Nomor HP</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Alamat</th>
              <th className="py-3 px-4">Kontak Darurat</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4 text-center">Fit to Work</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.map((emp) => {
              const activeStatus = getActiveStatus(emp);
              const ftw = getLatestFitToWork(emp);
              return (
              <tr key={emp.id} className={cn("hover:brightness-95 transition-all", rowBgClass(activeStatus?.type) || "hover:bg-slate-50/50")}>
                <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{emp.nik}</td>
                <td className="py-3 px-4 font-bold">
                  <button onClick={() => setEmployeeDetailTarget(emp.id)} className="text-slate-800 hover:text-blue-600 hover:underline transition-colors text-left">
                    {emp.fullName}
                  </button>
                </td>
                <td className="py-3 px-4 text-slate-600">{emp.birthDate}</td>
                <td className="py-3 px-4 text-slate-600">{emp.phone}</td>
                <td className="py-3 px-4 text-slate-600">{emp.email || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-slate-600 max-w-[160px] truncate" title={emp.address}>{emp.address || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-slate-600">{emp.emergencyContactPhone || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-center">
                  {activeStatus ? (
                    <span className={statusBadgeClass(activeStatus.type)}>{activeStatus.type}</span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Bersih
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-center">
                  {!ftw ? (
                    <span className="text-slate-300 font-bold">-</span>
                  ) : ftw.isFit ? (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Fit
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-rose-50 text-rose-600 border border-rose-100">
                      Tidak Fit
                    </span>
                  )}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center justify-center space-x-1">
                    <button
                      onClick={() => setEmployeeDetailTarget(emp.id)}
                      className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors"
                      title="Detail Karyawan"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleStartEdit(emp)}
                      className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(emp.id)}
                      className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-400 text-xs font-medium">
                  Belum ada data karyawan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
        <span>Menampilkan {filtered.length} dari {employees.length} karyawan</span>
        <span>Database Terkoneksi</span>
      </div>

      {/* MODAL FORM TERPADU (TAMBAH KARYAWAN & FINANSIAL SEKALIGUS) */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">{editingEmployeeId ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}</h2>
                <p className="text-[11px] text-slate-400 mt-1 max-w-md leading-relaxed">
                  {editingEmployeeId
                    ? 'Ubah data pribadi, kontak, & master rate payroll karyawan ini.'
                    : 'Isi data pribadi & kontak karyawan. Jabatan diatur belakangan secara terpisah di Basis Data Payroll.'}
                </p>
              </div>
              <button
                onClick={() => { setShowForm(false); setEditingEmployeeId(null); }}
                className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* SECTION 1: DATA PRIBADI & KONTAK */}
              <div>
                <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider border-b border-slate-100 pb-2 mb-4">
                  1. Informasi Pribadi & Kontak
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor KTP (NIK) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      placeholder="3174xxxxxxxxxxxx"
                      value={form.nik}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          nik: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <input
                      placeholder="Nama sesuai KTP"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Tanggal Lahir <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={form.birthDate}
                      onChange={(e) =>
                        setForm({ ...form, birthDate: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor Handphone <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="08xxxxxxxxxx"
                      value={form.phone}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          phone: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Email <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="nama@email.com"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Alamat <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <textarea
                      placeholder="Alamat domisili sesuai KTP/tempat tinggal"
                      value={form.address}
                      onChange={(e) =>
                        setForm({ ...form, address: e.target.value })
                      }
                      rows={2}
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700 resize-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor Kontak Darurat <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="08xxxxxxxxxx (bukan nomor karyawan sendiri)"
                      value={form.emergencyContactPhone}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          emergencyContactPhone: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>
                </div>
              </div>

              {/* Master Rate Payroll - HANYA bisa diedit dari sini, nggak bisa lagi
                  dari Atur Gaji maupun dari Project manapun. */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Master Rate Payroll <span className="text-slate-400 normal-case font-normal">(opsional - bisa diisi belakangan)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tipe Karyawan</label>
                    <select
                      value={form.employeeType}
                      onChange={(e) => setForm({ ...form, employeeType: e.target.value as "" | "Harian" | "Bulanan" })}
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="">Belum ditentukan</option>
                      <option value="Harian">Harian</option>
                      <option value="Bulanan">Bulanan</option>
                    </select>
                  </div>

                  {form.employeeType === "Bulanan" && (
                    <>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Gaji Pokok / Bulan</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.basicSalary} onChange={(v) => setForm({ ...form, basicSalary: v })} />
                        {editingEmployeeId && (
                          <span className="text-[9px] text-blue-500 mt-1 block">
                            Kalau nominalnya diubah, sistem otomatis nyimpen ini sebagai gaji baru mulai hari ini - gaji periode-periode sebelumnya TETAP tersimpan di Riwayat Gaji, nggak ketimpa.
                          </span>
                        )}
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Allowance / Bulan</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.allowance} onChange={(v) => setForm({ ...form, allowance: v })} />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Standby / Hari</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.standbyRate} onChange={(v) => setForm({ ...form, standbyRate: v })} />
                        <span className="text-[9px] text-slate-400 mt-1 block">Dibayar terpisah saat status Standby</span>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Overtime / 0.5 Jam</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.overtimeRate} onChange={(v) => setForm({ ...form, overtimeRate: v })} />
                        <span className="text-[9px] text-slate-400 mt-1 block">Satuan setengah jam, sama seperti karyawan Harian</span>
                      </div>
                    </>
                  )}

                  {form.employeeType === "Harian" && (
                    <>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Gaji Harian (Full Day)</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.dailyRate} onChange={(v) => setForm({ ...form, dailyRate: v })} />
                        <span className="text-[9px] text-slate-400 mt-1 block">100% kalau Pagi & Siang, 50% kalau cuma salah satu shift</span>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Standby</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.standbyRate} onChange={(v) => setForm({ ...form, standbyRate: v })} />
                        <span className="text-[9px] text-slate-400 mt-1 block">Nominal sendiri, terpisah dari Gaji Harian</span>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Overtime / 0.5 Jam</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.overtimeRate} onChange={(v) => setForm({ ...form, overtimeRate: v })} />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Allowance</label>
                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.allowance} onChange={(v) => setForm({ ...form, allowance: v })} />
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5 text-[11px] text-blue-700">
                ℹ️ Jabatan & Proyek diisi terpisah nanti di menu
                <span className="font-bold"> Basis Data Payroll → Assign Gaji</span>, setelah karyawan ini
                tersimpan. Rate Gaji Harian/Standby/Overtime/Allowance di atas jadi MASTER, cuma bisa
                diubah dari sini - nggak bisa lagi dari Atur Gaji atau Project manapun.
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button
                onClick={() => { setShowForm(false); setEditingEmployeeId(null); }}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleSubmit}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                {editingEmployeeId ? 'Simpan Perubahan' : 'Simpan Data Karyawan'}
              </button>
            </div>
          </div>
        </div>
      )}

    </Card>
  );
}