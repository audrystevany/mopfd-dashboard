import React, { useState } from "react";
import { Plus, Search, Edit2, Trash2, X, Eye, ShieldAlert, HeartPulse } from "lucide-react";
import { Card, CardTitle } from "./Card";
import { useAppContext } from "../store";
import { cn } from "../lib/utils";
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
  const { employees, setEmployees, setManpowerList, manpowerList, warningLetters, projectHistory, roleHistory, fitToWorkRecords } = useAppContext();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);

  // State form - CUMA data pribadi & kontak. Jabatan/Proyek/Gaji diisi belakangan
  // di Basis Data Payroll (Kelola Base Data) lewat form "Assign Gaji", supaya
  // orangnya sama (connect by ID/nama), tapi datanya kesimpen terpisah.
  const [form, setForm] = useState({
    nik: "",
    fullName: "",
    birthDate: "",
    phone: "",
    email: "",
  });

  const resetForm = () => {
    setForm({
      nik: "",
      fullName: "",
      birthDate: "",
      phone: "",
      email: "",
    });
  };

  const handleAdd = () => {
    if (!form.nik || !form.fullName || !form.birthDate || !form.phone || !form.email) {
      alert("Lengkapi seluruh data pribadi & kontak.");
      return;
    }

    const nextId = `EMP-${String(employees.length + 1).padStart(3, "0")}`;

    const newEmployee: Employee = {
      id: nextId,
      nik: form.nik,
      fullName: form.fullName,
      birthDate: form.birthDate,
      phone: form.phone,
      email: form.email,
    };

    // Cukup simpan data pribadi di sini. Jabatan/Proyek/Gaji Pokok/Rate Lembur
    // TIDAK dibuat di sini lagi - itu diisi terpisah di Basis Data Payroll
    // ("Kelola Base Data" -> "Assign Gaji"), supaya alurnya jelas: identitas
    // dulu di sini, urusan payroll baru diisi belakangan, tapi tetap
    // terhubung ke orang yang sama lewat ID yang sama.
    setEmployees((prev) => [newEmployee, ...prev]);
    resetForm();
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    if (confirm("Hapus data karyawan beserta data finansialnya?")) {
      // Hapus dari kedua context supaya tidak nyangkut di BaseDataManpowerWidget
      setEmployees((prev) => prev.filter((e) => e.id !== id));
      setManpowerList((prev) => prev.filter((m) => m.id !== id));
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
  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);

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
          onClick={() => setShowForm(true)}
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
                <td className="py-3 px-4 font-bold text-slate-800">{emp.fullName}</td>
                <td className="py-3 px-4 text-slate-600">{emp.birthDate}</td>
                <td className="py-3 px-4 text-slate-600">{emp.phone}</td>
                <td className="py-3 px-4 text-slate-600">{emp.email}</td>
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
                      onClick={() => setDetailEmployee(emp)}
                      className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors"
                      title="Detail Karyawan"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors" title="Edit">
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
                <td colSpan={8} className="py-10 text-center text-slate-400 text-xs font-medium">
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
                <h2 className="font-bold text-base text-slate-800">Tambah Karyawan Baru</h2>
                <p className="text-[11px] text-slate-400 mt-1 max-w-md leading-relaxed">
                  Isi data pribadi & kontak karyawan. Jabatan, proyek, dan gaji
                  diatur belakangan secara terpisah di Basis Data Payroll.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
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
                      Nomor KTP (NIK)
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
                      Nama Lengkap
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
                      Tanggal Lahir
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
                      Nomor Handphone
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
                      Email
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
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5 text-[11px] text-blue-700">
                ℹ️ Jabatan, Proyek, Gaji Pokok, dan Rate Lembur diisi terpisah nanti di menu
                <span className="font-bold"> Basis Data Payroll → Assign Gaji</span>, setelah karyawan ini
                tersimpan. Data akan tetap terhubung ke orang yang sama.
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleAdd}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                Simpan Data Karyawan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETAIL KARYAWAN - status SP/Blacklist, riwayat proyek & riwayat SP, semua otomatis dari data yang sudah ada */}
      {detailEmployee && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">{detailEmployee.fullName}</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
                  {detailEmployee.id} &middot; {detailEmployee.role || 'Belum di-assign ke Basis Data Payroll'}
                </span>
              </div>
              <button
                onClick={() => setDetailEmployee(null)}
                className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Status Disiplin */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                  Status Disiplin Saat Ini
                </h3>
                {(() => {
                  const active = getActiveStatus(detailEmployee);
                  return active ? (
                    <div className="flex items-center gap-2">
                      <span className={statusBadgeClass(active.type)}>{active.type}</span>
                      <span className="text-[11px] text-slate-400 font-mono">Aktif sejak {active.dateIssued}</span>
                    </div>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Bersih &middot; Tidak Ada SP Aktif
                    </span>
                  );
                })()}
              </div>

              {/* Info Kontak */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Informasi Kontak</h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-slate-50 border border-slate-100 rounded-lg p-3">
                  <div><span className="text-slate-400">NIK</span><br /><span className="font-bold text-slate-700 font-mono">{detailEmployee.nik}</span></div>
                  <div><span className="text-slate-400">Tanggal Lahir</span><br /><span className="font-bold text-slate-700">{detailEmployee.birthDate}</span></div>
                  <div><span className="text-slate-400">No. HP</span><br /><span className="font-bold text-slate-700">{detailEmployee.phone}</span></div>
                  <div><span className="text-slate-400">Email</span><br /><span className="font-bold text-slate-700 truncate block">{detailEmployee.email}</span></div>
                </div>
              </div>

              {/* Riwayat Penempatan Proyek */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Penempatan Proyek</h3>
                {(() => {
                  const active = getActivePlacement(detailEmployee);
                  const lastPrev = getLastPreviousWorkDate(detailEmployee);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                        <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">Proyek Aktif Saat Ini</span>
                        <span className="text-sm font-bold text-blue-800">{active?.project || detailEmployee.project || '-'}</span>
                        {active && <span className="text-[10px] text-blue-500 block mt-0.5">Sejak {active.dateStart}</span>}
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Tanggal Terakhir Kerja (Proyek Sebelumnya)</span>
                        {lastPrev ? (
                          <>
                            <span className="text-sm font-bold text-slate-800">{lastPrev.dateEnd}</span>
                            <span className="text-[10px] text-slate-500 block mt-0.5">di {lastPrev.project}</span>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">Belum pernah pindah proyek.</span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">Riwayat Lengkap (Terbaru &rarr; Terlama)</span>
                <div className="space-y-1.5">
                  {getPlacementHistory(detailEmployee).length === 0 ? (
                    <span className="text-[11px] text-slate-400">Belum ada riwayat penempatan tercatat.</span>
                  ) : (
                    getPlacementHistory(detailEmployee).map((p) => (
                      <div key={p.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">{p.project}</span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {p.dateStart} &rarr; {p.dateEnd || 'sekarang'}
                          </span>
                        </div>
                        <span className={cn(
                          "text-[9px] px-2 py-0.5 rounded font-bold uppercase",
                          p.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                        )}>
                          {p.isActive ? 'Aktif' : 'Selesai'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Riwayat Jabatan */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Riwayat Jabatan</h3>
                {(() => {
                  const activeRole = getActiveRole(detailEmployee);
                  return (
                    <div className="bg-purple-50 border border-purple-100 rounded-lg p-3 mb-3">
                      <span className="text-[9px] font-bold text-purple-600 uppercase tracking-wider block">Jabatan Aktif Saat Ini</span>
                      <span className="text-sm font-bold text-purple-800">{activeRole?.role || detailEmployee.role || '-'}</span>
                      {activeRole && <span className="text-[10px] text-purple-500 block mt-0.5">Sejak {activeRole.dateStart}</span>}
                    </div>
                  );
                })()}

                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">Riwayat Lengkap (Terbaru &rarr; Terlama)</span>
                <div className="space-y-1.5">
                  {getRoleHistory(detailEmployee).length === 0 ? (
                    <span className="text-[11px] text-slate-400">Belum ada riwayat jabatan tercatat.</span>
                  ) : (
                    getRoleHistory(detailEmployee).map((r) => (
                      <div key={r.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">{r.role}</span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {r.dateStart} &rarr; {r.dateEnd || 'sekarang'}
                          </span>
                        </div>
                        <span className={cn(
                          "text-[9px] px-2 py-0.5 rounded font-bold uppercase",
                          r.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                        )}>
                          {r.isActive ? 'Aktif' : 'Selesai'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Fit to Work */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                  Status Fit to Work
                </h3>
                {(() => {
                  const ftw = getLatestFitToWork(detailEmployee);
                  if (!ftw) {
                    return (
                      <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-slate-100 text-slate-500 inline-block">
                        Belum Pernah Diperiksa
                      </span>
                    );
                  }
                  const flagged = Object.entries(ftw.items).filter(([, checked]) => checked);
                  return (
                    <div className={cn(
                      "rounded-lg p-3 border",
                      ftw.isFit ? "bg-emerald-50 border-emerald-100" : "bg-rose-50 border-rose-100"
                    )}>
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "text-[10px] px-2 py-0.5 rounded font-bold uppercase",
                          ftw.isFit ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                        )}>
                          {ftw.isFit ? 'Fit to Work' : `Tidak Fit (${flagged.length} kriteria)`}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">Diperiksa {ftw.date}{ftw.checkedBy ? ` oleh ${ftw.checkedBy}` : ''}</span>
                      </div>
                      {!ftw.isFit && flagged.length > 0 && (
                        <ul className="mt-2 space-y-0.5">
                          {flagged.map(([key]) => (
                            <li key={key} className="text-[11px] text-rose-700 font-medium">&bull; {FIT_TO_WORK_ITEM_LABELS[key] || key}</li>
                          ))}
                        </ul>
                      )}
                      {ftw.notes && <p className="text-[11px] text-slate-600 mt-2 italic">"{ftw.notes}"</p>}
                    </div>
                  );
                })()}
              </div>

              {/* Riwayat SP / Blacklist */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Riwayat Surat Peringatan</h3>
                <div className="space-y-1.5">
                  {getWarningHistory(detailEmployee).length === 0 ? (
                    <span className="text-[11px] text-slate-400">Tidak ada riwayat surat peringatan.</span>
                  ) : (
                    getWarningHistory(detailEmployee).map((l) => (
                      <div key={l.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className={statusBadgeClass(l.type)}>{l.type}</span>
                          <span className="text-[10px] text-slate-500 font-mono">{l.dateIssued}</span>
                        </div>
                        <span
                          className={cn(
                            "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase",
                            l.status === "Aktif" ? "bg-emerald-100 text-emerald-700" :
                            l.status === "Selesai" ? "bg-slate-200 text-slate-600" :
                            "bg-red-100 text-red-700"
                          )}
                        >
                          {l.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button
                onClick={() => setDetailEmployee(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}