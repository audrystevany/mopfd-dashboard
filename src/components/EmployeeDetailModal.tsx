import React from 'react';
import { X, ShieldAlert, HeartPulse } from 'lucide-react';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Employee, WarningLetter, Role, RateHistoryEntry, SalaryHistoryEntry } from '../types';
import { FIT_TO_WORK_ITEM_LABELS } from './FittoWorkWidget';
import { RatePeriodManager } from './RatePeriodManager';
import { buildWorkStats, EMPTY_WORK_STATS } from '../lib/workStats';
import { sanctionMatchesEmployee, sortSanctions, levelBadgeClass, formatSanctionDate, formatRp } from '../lib/sanction';

// Rate project-specific YANG SEDANG AKTIF (kalau ada) buat satu karyawan+
// project, format ringkas buat ditampilkan di samping nama proyek. Kalau
// belum ada entri khusus project itu, dianggap masih ikut rate default -
// labelnya diambil dari rate default yang sedang aktif.
const formatPlacementRate = (
  employee: Pick<Employee, 'dailyRate' | 'standbyRate' | 'overtimeRate' | 'allowance' | 'basicSalary' | 'employeeType'>,
  employeeId: string,
  project: string,
  rateHistory: RateHistoryEntry[],
  salaryHistory: SalaryHistoryEntry[]
) => {
  // Satu orang bisa punya >1 posisi aktif di project yang sama - tampilkan
  // semuanya, mis. "Welder Rp 200.000/hari · Helper Rp 150.000/hari".
  if (employee.employeeType === 'Bulanan') {
    const own = salaryHistory.filter((s) => s.manpowerId === employeeId && s.project === project && s.isActive);
    if (own.length > 0) {
      return { label: own.map((s) => `${s.position ? `${s.position} ` : ''}Rp ${s.amount.toLocaleString('id-ID')}/bln`).join(' · '), hasOwnRate: true };
    }
    const fallback = salaryHistory.find((s) => s.manpowerId === employeeId && s.project == null && s.isActive);
    const amount = fallback?.amount ?? employee.basicSalary ?? 0;
    return { label: `Rp ${amount.toLocaleString('id-ID')}/bln`, hasOwnRate: false };
  }
  const own = rateHistory.filter((r) => r.manpowerId === employeeId && r.project === project && r.isActive);
  if (own.length > 0) {
    return { label: own.map((r) => `${r.position ? `${r.position} ` : ''}Rp ${r.dailyRate.toLocaleString('id-ID')}/hari`).join(' · '), hasOwnRate: true };
  }
  const fallback = rateHistory.find((r) => r.manpowerId === employeeId && r.project == null && r.isActive);
  const dailyRate = fallback?.dailyRate ?? employee.dailyRate ?? 0;
  return { label: `Rp ${dailyRate.toLocaleString('id-ID')}/hari`, hasOwnRate: false };
};

// ============================================================================
// Modal Detail Karyawan - REUSABLE, dirender SEKALI di App.tsx dan dikontrol
// lewat context (employeeDetailTarget/setEmployeeDetailTarget). Widget manapun
// tinggal panggil setEmployeeDetailTarget(nama-atau-id) buat munculin ini,
// nggak perlu bikin modal detail sendiri-sendiri di tiap tempat.
// Isinya sama persis kayak yang sebelumnya cuma ada di Database Karyawan.
// ============================================================================

const statusBadgeClass = (type: string) =>
  cn(
    "text-[10px] px-2 py-0.5 rounded font-bold uppercase",
    type === "SP 1" && "bg-amber-100 text-amber-700 border border-amber-200",
    type === "SP 2" && "bg-orange-100 text-orange-700 border border-orange-200",
    type === "SP 3" && "bg-rose-100 text-rose-700 border border-rose-200",
    type === "Blacklist" && "bg-slate-900 text-white border border-slate-900"
  );

export function EmployeeDetailModal({ role }: { role: Role }) {
  const {
    employeeDetailTarget,
    setEmployeeDetailTarget,
    employees,
    manpowerList,
    warningLetters,
    projectHistory,
    roleHistory,
    fitToWorkRecords,
    salaryHistory,
    rateHistory,
    sanctions,
    attendanceHistory,
  } = useAppContext();

  if (!employeeDetailTarget) return null;

  // Cocokkan target (bisa ID atau nama) ke data Employee - by ID dulu, fallback by nama
  const detailEmployee: Employee | undefined =
    employees.find((e) => e.id === employeeDetailTarget) ||
    employees.find((e) => e.fullName.trim().toLowerCase() === employeeDetailTarget.trim().toLowerCase());

  const close = () => setEmployeeDetailTarget(null);

  if (!detailEmployee) {
    return (
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
        <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl text-center">
          <p className="text-sm font-bold text-slate-700 mb-1">Data karyawan tidak ditemukan</p>
          <p className="text-xs text-slate-400 mb-4">"{employeeDetailTarget}" belum terdaftar di Database Karyawan.</p>
          <button onClick={close} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors">
            Tutup
          </button>
        </div>
      </div>
    );
  }

  const matchesEmployee = (letter: WarningLetter, emp: Employee) =>
    letter.manpowerId === emp.id ||
    letter.manpowerName.trim().toLowerCase() === emp.fullName.trim().toLowerCase();

  const SP_SEVERITY: Record<string, number> = { "SP 1": 1, "SP 2": 2, "SP 3": 3, "Blacklist": 4 };

  const getActiveStatus = (emp: Employee) => {
    const active = warningLetters.filter((l) => l.status === "Aktif" && matchesEmployee(l, emp));
    if (active.length === 0) return null;
    return [...active].sort((a, b) => (SP_SEVERITY[b.type] ?? 0) - (SP_SEVERITY[a.type] ?? 0))[0];
  };

  const getWarningHistory = (emp: Employee) =>
    warningLetters.filter((l) => matchesEmployee(l, emp)).sort((a, b) => b.dateIssued.localeCompare(a.dateIssued));

  const getPlacementHistory = (emp: Employee) =>
    projectHistory.filter((p) => p.manpowerId === emp.id).sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  // FIX: sebelumnya cuma ngambil SATU placement aktif (`.find`), padahal
  // sekarang satu karyawan boleh aktif di lebih dari satu proyek sekaligus -
  // jadi ini harus ngambil SEMUA placement yang isActive, bukan cuma yang
  // pertama ketemu.
  const getActivePlacements = (emp: Employee) =>
    projectHistory.filter((p) => p.manpowerId === emp.id && p.isActive).sort((a, b) => a.dateStart.localeCompare(b.dateStart));

  const getLastPreviousWorkDate = (emp: Employee) => {
    const closed = getPlacementHistory(emp).filter((p) => !p.isActive && p.dateEnd);
    if (closed.length === 0) return null;
    const latest = closed[0];
    return { project: latest.project, dateEnd: latest.dateEnd as string };
  };

  const getRoleHistory = (emp: Employee) =>
    roleHistory.filter((r) => r.manpowerId === emp.id).sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  const getActiveRole = (emp: Employee) =>
    roleHistory.find((r) => r.manpowerId === emp.id && r.isActive) || null;

  const resolveManpowerId = (emp: Employee): string | null => {
    const direct = manpowerList.find((m) => m.id === emp.id);
    if (direct) return direct.id;
    const byName = manpowerList.find((m) => m.name.trim().toLowerCase() === emp.fullName.trim().toLowerCase());
    return byName ? byName.id : null;
  };

  const getLatestFitToWork = (emp: Employee) => {
    const mpId = resolveManpowerId(emp);
    if (!mpId) return null;
    const records = fitToWorkRecords.filter((r) => r.manpowerId === mpId).sort((a, b) => b.date.localeCompare(a.date));
    return records[0] || null;
  };

  const activeStatus = getActiveStatus(detailEmployee);
  const activePlacements = getActivePlacements(detailEmployee);
  const lastPrev = getLastPreviousWorkDate(detailEmployee);
  const activeRole = getActiveRole(detailEmployee);
  const ftw = getLatestFitToWork(detailEmployee);
  const flagged = ftw ? Object.entries(ftw.items).filter(([, checked]) => checked) : [];

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto shadow-xl">
        <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-base text-slate-800">{detailEmployee.fullName}</h2>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              {detailEmployee.id} &middot; {detailEmployee.role || 'Belum di-assign ke Basis Data Payroll'}
            </span>
          </div>
          <button
            onClick={close}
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
            {activeStatus ? (
              <div className="flex items-center gap-2">
                <span className={statusBadgeClass(activeStatus.type)}>{activeStatus.type}</span>
                <span className="text-[11px] text-slate-400 font-mono">Aktif sejak {activeStatus.dateIssued}</span>
              </div>
            ) : (
              <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                Bersih &middot; Tidak Ada SP Aktif
              </span>
            )}
          </div>

          {/* Ringkasan Kerja - sama dengan kolom Jumlah Project & Total Hari
              Kerja di tabel Database Karyawan. */}
          {(() => {
            const st = buildWorkStats(projectHistory, attendanceHistory).get(detailEmployee.id) || EMPTY_WORK_STATS;
            return (
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Ringkasan Kerja</h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-slate-50 border border-slate-100 rounded-lg p-3">
                  <div>
                    <span className="text-slate-400">Jumlah Project</span><br />
                    <span className="font-bold text-slate-700">{st.projects.length}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Total Hari Kerja</span><br />
                    <span className="font-bold text-slate-700">{st.hariKerja} hari</span>
                  </div>
                  {st.projects.length > 0 && (
                    <div className="col-span-2 flex flex-wrap gap-1 pt-1">
                      {st.projects.map((p) => (
                        <span key={p} className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 border border-blue-100">{p}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Info Kontak */}
          <div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Informasi Kontak</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-slate-50 border border-slate-100 rounded-lg p-3">
              <div><span className="text-slate-400">NIK</span><br /><span className="font-bold text-slate-700 font-mono">{detailEmployee.nik}</span></div>
              <div><span className="text-slate-400">Tanggal Lahir</span><br /><span className="font-bold text-slate-700">{detailEmployee.birthDate}</span></div>
              <div><span className="text-slate-400">No. HP</span><br /><span className="font-bold text-slate-700">{detailEmployee.phone}</span></div>
              <div><span className="text-slate-400">Email</span><br /><span className="font-bold text-slate-700 truncate block">{detailEmployee.email}</span></div>
              <div className="col-span-2">
                <span className="text-slate-400">Alamat</span><br />
                <span className="font-bold text-slate-700">{detailEmployee.address || '-'}</span>
              </div>
            </div>
          </div>

          {/* Kontak Darurat */}
          <div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Kontak Darurat</h3>
            <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 text-xs">
              <span className="text-amber-600/70">No. HP</span><br />
              <span className="font-bold text-amber-800">{detailEmployee.emergencyContactPhone || '-'}</span>
            </div>
          </div>

          {/* Master Rate Payroll - ringkasan cepat, nilai efektif SAAT INI.
              Untuk kelola periode (tambah/edit/hapus, termasuk per project),
              lihat "Periode Rate" di bawah. */}
          {detailEmployee.employeeType === 'Harian' && (
            <div>
              <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Rate Default (Harian)</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs bg-blue-50 border border-blue-100 rounded-lg p-3 mb-3">
                <div><span className="text-blue-600/70">Gaji Harian (Full Day)</span><br /><span className="font-bold text-blue-800">Rp {(detailEmployee.dailyRate || 0).toLocaleString('id-ID')}</span></div>
                <div><span className="text-blue-600/70">Rate Standby</span><br /><span className="font-bold text-blue-800">Rp {(detailEmployee.standbyRate || 0).toLocaleString('id-ID')}</span></div>
                <div><span className="text-blue-600/70">Rate Overtime / 0.5 Jam</span><br /><span className="font-bold text-blue-800">Rp {(detailEmployee.overtimeRate || 0).toLocaleString('id-ID')}</span></div>
                <div><span className="text-blue-600/70">Allowance</span><br /><span className="font-bold text-blue-800">Rp {(detailEmployee.allowance || 0).toLocaleString('id-ID')}</span></div>
              </div>
              <RatePeriodManager employeeId={detailEmployee.id} role={role} />
            </div>
          )}

          {/* Gaji Bulanan - ringkasan cepat, nilai efektif SAAT INI. Untuk
              kelola periode (tambah/edit/hapus, termasuk per project), lihat
              "Periode Rate" di bawah. */}
          {detailEmployee.employeeType === 'Bulanan' && (
            <div>
              <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Gaji Default (Bulanan)</h3>
              <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 mb-3">
                <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">Gaji Default Saat Ini</span>
                <span className="text-sm font-bold text-blue-800">Rp {(detailEmployee.basicSalary || 0).toLocaleString('id-ID')} / bulan</span>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="bg-amber-50 border border-amber-100 rounded-lg p-3">
                  <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider block">Allowance / Hari</span>
                  <span className="text-xs font-bold text-amber-800">Rp {(detailEmployee.allowance || 0).toLocaleString('id-ID')}</span>
                </div>
                <div className="bg-purple-50 border border-purple-100 rounded-lg p-3">
                  <span className="text-[9px] font-bold text-purple-600 uppercase tracking-wider block">Rate Standby</span>
                  <span className="text-xs font-bold text-purple-800">Rp {(detailEmployee.standbyRate || 0).toLocaleString('id-ID')}</span>
                </div>
                <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                  <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">Overtime / 0.5 Jam</span>
                  <span className="text-xs font-bold text-blue-800">Rp {(detailEmployee.overtimeRate || 0).toLocaleString('id-ID')}</span>
                </div>
              </div>
              <RatePeriodManager employeeId={detailEmployee.id} role={role} />
            </div>
          )}

          {/* Riwayat Penempatan Proyek */}
          <div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Penempatan Proyek</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <div className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">
                  Proyek Aktif Saat Ini {activePlacements.length > 1 && `(${activePlacements.length} proyek)`}
                </span>
                {activePlacements.length === 0 ? (
                  <span className="text-sm font-bold text-blue-800">{detailEmployee.project || '-'}</span>
                ) : (
                  <div className="space-y-1 mt-1">
                    {activePlacements.map((p) => {
                      const { label, hasOwnRate } = formatPlacementRate(detailEmployee, detailEmployee.id, p.project, rateHistory, salaryHistory);
                      return (
                        <div key={p.id} className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-blue-800">{p.project}</span>
                          <span className="text-[10px] text-blue-500">sejak {p.dateStart}</span>
                          <span className={cn("text-[10px] font-bold", hasOwnRate ? "text-emerald-600" : "text-blue-400")}>
                            {label}{!hasOwnRate && ' (default)'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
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

            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">Riwayat Lengkap (Terbaru &rarr; Terlama)</span>
            <div className="space-y-1.5">
              {getPlacementHistory(detailEmployee).length === 0 ? (
                <span className="text-[11px] text-slate-400">Belum ada riwayat penempatan tercatat.</span>
              ) : (
                getPlacementHistory(detailEmployee).map((p) => {
                  const { label, hasOwnRate } = formatPlacementRate(detailEmployee, detailEmployee.id, p.project, rateHistory, salaryHistory);
                  return (
                    <div key={p.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">{p.project}</span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {p.dateStart} &rarr; {p.dateEnd || 'sekarang'}
                        </span>
                        <span className={cn("text-[10px] font-bold block", hasOwnRate ? "text-emerald-600" : "text-slate-400")}>
                          {label}{!hasOwnRate && ' (default)'}
                        </span>
                      </div>
                      <span className={cn(
                        "text-[9px] px-2 py-0.5 rounded font-bold uppercase",
                        p.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                      )}>
                        {p.isActive ? 'Aktif' : 'Selesai'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Riwayat Jabatan */}
          <div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Riwayat Jabatan</h3>
            <div className="bg-purple-50 border border-purple-100 rounded-lg p-3 mb-3">
              <span className="text-[9px] font-bold text-purple-600 uppercase tracking-wider block">Jabatan Aktif Saat Ini</span>
              <span className="text-sm font-bold text-purple-800">{activeRole?.role || detailEmployee.role || '-'}</span>
              {activeRole && <span className="text-[10px] text-purple-500 block mt-0.5">Sejak {activeRole.dateStart}</span>}
            </div>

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
            {!ftw ? (
              <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-slate-100 text-slate-500 inline-block">
                Belum Pernah Diperiksa
              </span>
            ) : (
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
            )}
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

          {/* Riwayat Sanksi (menu Sanksi) - beda dari SP, di sini ikut
              ditampilkan alasan/kronologinya. */}
          {(() => {
            const history = sortSanctions(sanctions.filter((x) => sanctionMatchesEmployee(x, detailEmployee)));
            return (
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Riwayat Sanksi</h3>
                <div className="space-y-1.5">
                  {history.length === 0 ? (
                    <span className="text-[11px] text-slate-400">Tidak ada riwayat sanksi.</span>
                  ) : history.map((x) => (
                    <div key={x.id} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={levelBadgeClass(x.adminSanction)}>{x.adminSanction}</span>
                          <span className="text-[10px] text-slate-500 font-mono">{formatSanctionDate(x.date)}</span>
                          <span className="text-[10px] text-slate-500">{x.project} · {x.category}</span>
                        </div>
                        <span
                          className={cn(
                            "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0",
                            x.status === "Aktif" ? "bg-emerald-100 text-emerald-700" :
                            x.status === "Selesai" ? "bg-slate-200 text-slate-600" :
                            "bg-red-100 text-red-700"
                          )}
                        >
                          {x.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 mt-1 whitespace-pre-line">{x.chronology}</p>
                      {x.fine ? <p className="text-[10px] text-rose-600 font-bold mt-0.5">Denda {formatRp(x.fine)}</p> : null}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
          <button
            onClick={close}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}