import React, { useMemo, useState } from "react";
import { Plus, Search, Edit2, Trash2, X, Eye, ShieldAlert, HeartPulse, FileSpreadsheet } from "lucide-react";
import { Card, CardTitle } from "./Card";
import { useAppContext } from "../store";
import { cn } from "../lib/utils";
import { api } from "../lib/api";
import { Role, Employee, Manpower, WarningLetter, ProjectPlacementEntry, RoleHistoryEntry, FitToWorkEntry } from "../types";
import { FIT_TO_WORK_ITEM_LABELS } from "./FittoWorkWidget";
import { useConfirm } from '../context/ConfirmContext';
import { EmployeeImport } from './EmployeeImport';
import { buildWorkStats, EMPTY_WORK_STATS } from '../lib/workStats';
import { getDisciplineSummary, levelBadgeClass, levelRowClass, formatSanctionDate, formatRp, normalizeLevel } from '../lib/sanction';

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
  const { employees, setEmployees, setManpowerList, manpowerList, warningLetters, setWarningLetters, projectHistory, setProjectHistory, roleHistory, setRoleHistory, fitToWorkRecords, setFitToWorkRecords, salaryHistory, setSalaryHistory, rateHistory, setRateHistory, insuranceList, setInsuranceList, attendanceHistory, setAttendanceHistory, setEmployeeDetailTarget, sanctions, setSanctions } = useAppContext();
  const askConfirm = useConfirm();

  const [search, setSearch] = useState("");
  // Urutan tabel: default (urutan input), project terbanyak, atau hari kerja terbanyak.
  const [sortBy, setSortBy] = useState<'default' | 'project' | 'hariKerja'>('default');
  // Karyawan yang lagi dibuka popup "Status Disiplin"-nya (alasan sanksi dll)
  const [disciplineTarget, setDisciplineTarget] = useState<Employee | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showForm, setShowForm] = useState(false);
  // null = mode Tambah (bikin baru), diisi id = mode Edit (ubah yang udah ada)
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);

  // State form - CUMA data pribadi & kontak + Tipe Karyawan. Input gaji/rate &
  // Riwayat Gaji udah DIPINDAH ke Modul Proyek -> tab "Gaji & Posisi" (per
  // project), jadi di sini nggak ada lagi field nominal gaji.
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
    });
    setShowForm(true);
  };

  const handleSubmit = () => {
    if (!form.nik || !form.fullName || !form.phone || !form.birthDate) {
      alert("Lengkapi Nama, NIK, No. HP, dan Tanggal Lahir terlebih dahulu (wajib diisi).");
      return;
    }

    // Cuma Tipe Karyawan - rate master (basicSalary/dailyRate/dll) SENGAJA
    // nggak dikirim, biar nilai yang udah ada nggak ketimpa kosong.
    const payrollFields = {
      employeeType: form.employeeType || undefined,
    };

    // ===== MODE EDIT: update karyawan yang udah ada =====
    if (editingEmployeeId) {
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
      // Tipe Karyawan juga dipakai di Manpower (Basis Data Payroll) -
      // sinkronkan biar nggak ketinggalan begitu master-nya diedit.
      setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, ...payrollFields } : m)));

      api.put(`/api/employees/${editingEmployeeId}`, {
        nik: updated.nik,
        fullName: updated.fullName,
        birthDate: updated.birthDate,
        phone: updated.phone,
        email: updated.email || null,
        address: updated.address || null,
        emergencyContactPhone: updated.emergencyContactPhone || null,
        employeeType: updated.employeeType || null,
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

    // Cukup simpan data pribadi + Tipe Karyawan di sini. Jabatan/Proyek diisi
    // di Basis Data Payroll, gaji/rate diisi per project di Modul Proyek ->
    // tab "Gaji & Posisi" - tetap terhubung ke orang yang sama lewat ID yang sama.
    // Update tampilan LANGSUNG (biar responsif, nggak nunggu network), lalu
    // kirim ke backend supaya beneran kesimpen ke database.
    setEmployees((prev) => [newEmployee, ...prev]);
    resetForm();
    setShowForm(false);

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
    }).catch((err) => {
      console.error('Gagal simpan karyawan baru ke backend:', err);
      // Rollback tampilan supaya nggak keliatan "berhasil" padahal nggak kesimpen
      setEmployees((prev) => prev.filter((e) => e.id !== newEmployee.id));
      alert(`Gagal menyimpan ke database: ${err.message}\n\nData TIDAK tersimpan. Coba periksa NIK/ID tidak duplikat, lalu ulangi.`);
    });
  };

  // Hapus karyawan SEKALIGUS semua data yang nempel ke ID-nya - Manpower,
  // Riwayat Penempatan Proyek, Riwayat Jabatan, Riwayat Rate, Riwayat Gaji,
  // Surat Peringatan, Fit to Work, BPJS, & absensi tercatat. Kalau salah satu
  // dari ini KELEWAT dihapus (baik cuma di tampilan doang atau di database-nya
  // beneran), baris lama itu bakal "nyangkut" di database - dan begitu ID ini
  // dipakai lagi buat karyawan baru (ID di-generate ulang dari ID yang masih
  // ada), data si karyawan LAMA (nama, gaji, dll) muncul lagi seolah-olah
  // punya karyawan baru itu. Makanya di sini WAJIB dibersihkan semuanya,
  // bukan cuma dari employees & manpowerList.
  const handleDelete = async (id: string) => {
    if (!(await askConfirm("Apakah kamu yakin mau menghapus data karyawan ini beserta seluruh data terkait (penempatan, riwayat gaji/rate, SP, absensi, dll)?\n\nTindakan ini tidak bisa dibatalkan.", { title: 'Hapus Karyawan', danger: true }))) return;

    setEmployees((prev) => prev.filter((e) => e.id !== id));
    setManpowerList((prev) => prev.filter((m) => m.id !== id));
    api.delete(`/api/employees/${id}`).catch((err) => {
      console.error('Gagal hapus karyawan di backend:', err);
      alert(`Gagal menghapus dari database: ${err.message}\n\nData mungkin muncul lagi kalau di-refresh.`);
    });
    api.delete(`/api/manpower/${id}`).catch((err) => console.error('Gagal hapus Manpower di backend:', err));

    const placementsToDelete = projectHistory.filter((p) => p.manpowerId === id);
    setProjectHistory((prev) => prev.filter((p) => p.manpowerId !== id));
    placementsToDelete.forEach((p) => api.delete(`/api/project-placements/${p.id}`).catch((err) => console.error('Gagal hapus Riwayat Penempatan:', err)));

    const rolesToDelete = roleHistory.filter((r) => r.manpowerId === id);
    setRoleHistory((prev) => prev.filter((r) => r.manpowerId !== id));
    rolesToDelete.forEach((r) => api.delete(`/api/role-history/${r.id}`).catch((err) => console.error('Gagal hapus Riwayat Jabatan:', err)));

    const ratesToDelete = rateHistory.filter((r) => r.manpowerId === id);
    setRateHistory((prev) => prev.filter((r) => r.manpowerId !== id));
    ratesToDelete.forEach((r) => api.delete(`/api/rate-history/${r.id}`).catch((err) => console.error('Gagal hapus Riwayat Rate:', err)));

    const salariesToDelete = salaryHistory.filter((s) => s.manpowerId === id);
    setSalaryHistory((prev) => prev.filter((s) => s.manpowerId !== id));
    salariesToDelete.forEach((s) => api.delete(`/api/salary-history/${s.id}`).catch((err) => console.error('Gagal hapus Riwayat Gaji:', err)));

    const lettersToDelete = warningLetters.filter((w) => w.manpowerId === id);
    setWarningLetters((prev) => prev.filter((w) => w.manpowerId !== id));
    lettersToDelete.forEach((w) => api.delete(`/api/warning-letters/${w.id}`).catch((err) => console.error('Gagal hapus Surat Peringatan:', err)));

    // Sanksi SENGAJA tidak ikut dihapus (catatan blacklist/PHK harus tetap
    // ada biar orangnya nggak kerekrut lagi). Cuma dilepas dari ID karyawan
    // ini - kalau nggak, ID yang nanti dipakai ulang buat karyawan baru bakal
    // "mewarisi" sanksinya. Orangnya tetap kecocok lewat NIK.
    const sanctionsToUnlink = sanctions.filter((x) => x.manpowerId === id);
    if (sanctionsToUnlink.length > 0) {
      setSanctions((prev) => prev.map((x) => (x.manpowerId === id ? { ...x, manpowerId: null } : x)));
      sanctionsToUnlink.forEach((x) => api.put(`/api/sanctions/${encodeURIComponent(x.id)}`, { employeeId: null }).catch((err) => console.error('Gagal lepas sanksi dari karyawan:', err)));
    }

    const fitToWorkToDelete = fitToWorkRecords.filter((f) => f.manpowerId === id);
    setFitToWorkRecords((prev) => prev.filter((f) => f.manpowerId !== id));
    fitToWorkToDelete.forEach((f) => api.delete(`/api/fit-to-work/${f.id}`).catch((err) => console.error('Gagal hapus Fit to Work:', err)));

    if (insuranceList.some((i) => i.manpowerId === id)) {
      setInsuranceList((prev) => prev.filter((i) => i.manpowerId !== id));
      api.delete(`/api/insurance/${id}`).catch((err) => console.error('Gagal hapus data BPJS:', err));
    }

    // Absensi tercatat per tanggal & proyek - satu karyawan bisa punya banyak
    // baris (beda tanggal, atau beda proyek di tanggal yang sama).
    const attendanceToDelete: { date: string; project: string }[] = [];
    attendanceHistory.forEach((day) => {
      day.records.forEach((r) => { if (r.id === id) attendanceToDelete.push({ date: day.date, project: r.project }); });
    });
    setAttendanceHistory((prev) => prev.map((day) => ({ ...day, records: day.records.filter((r) => r.id !== id) })));
    attendanceToDelete.forEach(({ date, project }) => api.delete(`/api/attendance/${date}/${id}/${encodeURIComponent(project)}`).catch((err) => console.error('Gagal hapus absensi:', err)));
  };

  // Jumlah project & total hari kerja per karyawan (lib/workStats.ts) -
  // sama persis dengan yang tampil di popup Detail Karyawan.
  const workStats = useMemo(() => buildWorkStats(projectHistory, attendanceHistory), [projectHistory, attendanceHistory]);
  const statsOf = (id: string) => workStats.get(id) || EMPTY_WORK_STATS;

  const filtered = employees
    .filter(
      (e) =>
        e.fullName.toLowerCase().includes(search.toLowerCase()) ||
        e.nik.includes(search)
    )
    .sort((a, b) => {
      if (sortBy === 'project') return statsOf(b.id).projects.length - statsOf(a.id).projects.length || statsOf(b.id).hariKerja - statsOf(a.id).hariKerja;
      if (sortBy === 'hariKerja') return statsOf(b.id).hariKerja - statsOf(a.id).hariKerja || statsOf(b.id).projects.length - statsOf(a.id).projects.length;
      return 0;
    });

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

  return (
    <Card>
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="mb-0">Database Karyawan</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Data Terpusat</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImport(true)} className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Import Excel
          </button>
          <button
            onClick={() => { setEditingEmployeeId(null); resetForm(); setShowForm(true); }}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Karyawan
          </button>
        </div>
      </div>
      {showImport && <EmployeeImport onClose={() => setShowImport(false)} />}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama / NIK..."
            className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="bg-white border border-slate-200 text-slate-600 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold cursor-pointer"
        >
          <option value="default">Urutkan: Default</option>
          <option value="project">Project Terbanyak</option>
          <option value="hariKerja">Hari Kerja Terbanyak</option>
        </select>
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
              <th className="py-3 px-4 text-center">Jumlah Project</th>
              <th className="py-3 px-4 text-center">Total Hari Kerja</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4 text-center">Fit to Work</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.map((emp) => {
              // Status = tingkat disiplin AKTIF tertinggi gabungan Surat
              // Peringatan + Sanksi. SP cuma tampil jenisnya; kalau ada Sanksi
              // aktif, badge-nya bisa diklik buat lihat alasan & detailnya.
              const discipline = getDisciplineSummary(emp, warningLetters, sanctions, matchesEmployee);
              const ftw = getLatestFitToWork(emp);
              return (
              <tr key={emp.id} className={cn("hover:brightness-95 transition-all", levelRowClass(discipline.top || undefined) || "hover:bg-slate-50/50")}>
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
                {(() => {
                  const st = statsOf(emp.id);
                  return (
                    <>
                      <td className="py-3 px-4 text-center" title={st.projects.length > 0 ? st.projects.join(', ') : 'Belum pernah ditugaskan ke project'}>
                        {st.projects.length > 0
                          ? <span className="font-bold text-slate-800">{st.projects.length}</span>
                          : <span className="text-slate-300">0</span>}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {st.hariKerja > 0
                          ? <span className="font-bold text-slate-800">{st.hariKerja} <span className="text-[10px] font-medium text-slate-400">hari</span></span>
                          : <span className="text-slate-300">0</span>}
                      </td>
                    </>
                  );
                })()}
                <td className="py-3 px-4 text-center">
                  {discipline.top && discipline.activeSanctions.length > 0 ? (
                    <button
                      onClick={() => setDisciplineTarget(emp)}
                      className="inline-flex flex-col items-center gap-0.5 group"
                      title={`${discipline.activeSanctions[0].category}: ${discipline.activeSanctions[0].chronology}`}
                    >
                      <span className={levelBadgeClass(discipline.top)}>{normalizeLevel(discipline.top)}</span>
                      <span className="text-[9px] font-bold text-blue-600 group-hover:underline">
                        Lihat alasan{discipline.activeSanctions.length + discipline.activeLetters.length > 1 ? ` (${discipline.activeSanctions.length + discipline.activeLetters.length})` : ''}
                      </span>
                    </button>
                  ) : discipline.top ? (
                    <span className={levelBadgeClass(discipline.top)}>{discipline.top}</span>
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
                <td colSpan={12} className="py-10 text-center text-slate-400 text-xs font-medium">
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
                    ? 'Ubah data pribadi, kontak, & tipe karyawan ini.'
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

              {/* Tipe Karyawan aja - nominal gaji/rate & Riwayat Gaji udah
                  dipindah ke Modul Proyek -> tab "Gaji & Posisi" (per project). */}
              <div>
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
                <p className="text-[9px] text-slate-400 mt-1.5">Gaji/rate &amp; riwayatnya diisi per project di Modul Proyek &rarr; tab "Gaji &amp; Posisi".</p>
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

      {/* Popup Status Disiplin: semua Sanksi & SP yang masih Aktif, lengkap
          dengan alasan/kronologinya. */}
      {disciplineTarget && (() => {
        const d = getDisciplineSummary(disciplineTarget, warningLetters, sanctions, matchesEmployee);
        return (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setDisciplineTarget(null)}>
            <div className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] overflow-y-auto shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-base text-slate-800">Status Disiplin — {disciplineTarget.fullName}</h2>
                  <p className="text-[11px] text-slate-400 mt-1">Sanksi & Surat Peringatan yang masih berstatus Aktif.</p>
                </div>
                <button onClick={() => setDisciplineTarget(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-6 space-y-3">
                {d.activeSanctions.map((x) => (
                  <div key={x.id} className="border border-slate-200 rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={levelBadgeClass(x.adminSanction)}>{x.adminSanction}</span>
                      <span className="text-[10px] font-mono text-slate-500">{formatSanctionDate(x.date)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                      <div><span className="text-slate-400">Project</span><br /><span className="font-bold text-slate-700">{x.project}</span></div>
                      <div><span className="text-slate-400">Posisi</span><br /><span className="font-bold text-slate-700">{x.position || '-'}</span></div>
                      <div><span className="text-slate-400">Findings Category</span><br /><span className="font-bold text-slate-700">{x.category}</span></div>
                      <div><span className="text-slate-400">Divisi</span><br /><span className="font-bold text-slate-700">{x.division || '-'}</span></div>
                      <div className="col-span-2"><span className="text-slate-400">Kronologi / Alasan</span><br /><span className="text-slate-700 whitespace-pre-line">{x.chronology}</span></div>
                      <div><span className="text-slate-400">Sanksi Denda</span><br /><span className="font-bold text-slate-700">{formatRp(x.fine)}</span></div>
                      <div><span className="text-slate-400">Lampiran</span><br /><span className="font-bold text-slate-700">{x.attachmentCount > 0 ? `${x.attachmentCount} foto (lihat di menu Sanksi)` : 'N/A'}</span></div>
                    </div>
                  </div>
                ))}
                {d.activeLetters.map((l) => (
                  <div key={l.id} className="flex items-center justify-between border border-slate-200 rounded-xl px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={levelBadgeClass(l.type)}>{l.type}</span>
                      <span className="text-[11px] text-slate-500">Surat Peringatan</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">{l.dateIssued}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </Card>
  );
}