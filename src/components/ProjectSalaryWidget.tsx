import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { RatePeriodManager } from './RatePeriodManager';
import { resolveHarianRate, resolveBulananRate } from '../lib/rateResolver';

// ============================================================================
// Gaji & Rate per Project - pindahan dari Database Karyawan. Input gaji/rate
// + Riwayat Gaji sekarang diisi di SINI, per project: semua periode yang
// ditambah/diedit di tab ini otomatis kesimpen dengan `project` = project ini
// (Riwayat Gaji buat Bulanan / Riwayat Rate buat Harian, tabel yang sama
// kayak sebelumnya). Absensi & payroll baca rate lewat rateResolver pakai
// project yang sama, jadi begitu diubah di sini langsung kepake di Absensi.
// ============================================================================

const toTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function ProjectSalaryWidget({ role, project }: { role: Role; project: string }) {
  const { employees, manpowerList, projectHistory, rateHistory, salaryHistory } = useAppContext();
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Tim project ini = siapa aja yang pernah/sedang ditugaskan di sini (Tim &
  // Penugasan). Satu orang bisa punya >1 baris penugasan - ambil sekali aja,
  // yang masih aktif duluan.
  const members = Array.from(
    projectHistory
      .filter((p) => p.project === project)
      .reduce((map, p) => {
        const prev = map.get(p.manpowerId);
        map.set(p.manpowerId, { manpowerId: p.manpowerId, isActive: (prev?.isActive ?? false) || p.isActive });
        return map;
      }, new Map<string, { manpowerId: string; isActive: boolean }>())
      .values()
  )
    .map((m) => {
      const emp = employees.find((e) => e.id === m.manpowerId);
      const name = emp?.fullName || manpowerList.find((x) => x.id === m.manpowerId)?.name || m.manpowerId;
      return { ...m, emp, name };
    })
    .filter((m) => m.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) || a.name.localeCompare(b.name));

  const todayStr = toTodayStr();

  // Rate yang BERLAKU hari ini di project ini (sama persis yang dipakai Absensi),
  // plus tanda apakah itu rate khusus project ini atau masih ikut Default/master.
  const currentRate = (employeeId: string, type?: 'Harian' | 'Bulanan') => {
    const emp = employees.find((e) => e.id === employeeId);
    if (type === 'Bulanan') {
      const hasOwn = salaryHistory.some((s) => s.manpowerId === employeeId && s.project === project && s.effectiveFrom <= todayStr && (!s.effectiveTo || s.effectiveTo >= todayStr));
      return { text: `Rp ${resolveBulananRate(emp, salaryHistory, employeeId, todayStr.slice(0, 7), project).amount.toLocaleString('id-ID')}/bln`, hasOwn };
    }
    if (type === 'Harian') {
      const hasOwn = rateHistory.some((r) => r.manpowerId === employeeId && r.project === project && r.effectiveFrom <= todayStr && (!r.effectiveTo || r.effectiveTo >= todayStr));
      return { text: `Rp ${resolveHarianRate(emp, rateHistory, employeeId, todayStr, project).dailyRate.toLocaleString('id-ID')}/hari`, hasOwn };
    }
    return null;
  };

  const periodCount = (employeeId: string, type?: 'Harian' | 'Bulanan') =>
    type === 'Bulanan'
      ? salaryHistory.filter((s) => s.manpowerId === employeeId && s.project === project).length
      : type === 'Harian'
        ? rateHistory.filter((r) => r.manpowerId === employeeId && r.project === project).length
        : 0;

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-base font-bold text-slate-900">Gaji & Rate — {project}</h2>
        <p className="text-xs text-slate-500 mt-1">
          Input gaji/rate & riwayatnya per karyawan khusus project ini. Perubahan langsung dipakai di Absensi & payroll project ini.
        </p>
      </div>

      <div className="relative max-w-xs">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama karyawan..."
          className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <th className="px-3 py-2 w-6"></th>
              <th className="px-3 py-2">Nama</th>
              <th className="px-3 py-2">Tipe</th>
              <th className="px-3 py-2">Rate Berlaku Hari Ini</th>
              <th className="px-3 py-2 text-center">Riwayat</th>
              <th className="px-3 py-2 text-center">Penugasan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-400">Belum ada karyawan yang ditugaskan ke proyek ini. Tambah dulu lewat Tim & Penugasan.</td></tr>
            ) : (
              members.map((m) => {
                const type = m.emp?.employeeType;
                const rate = currentRate(m.manpowerId, type);
                const isOpen = expandedId === m.manpowerId;
                return (
                  <React.Fragment key={m.manpowerId}>
                    <tr className="hover:bg-slate-50/50 transition-colors cursor-pointer" onClick={() => setExpandedId(isOpen ? null : m.manpowerId)}>
                      <td className="px-3 py-2 text-slate-400">{isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}</td>
                      <td className="px-3 py-2 text-xs font-bold text-slate-800">{m.name}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{type || <span className="text-slate-300">-</span>}</td>
                      <td className="px-3 py-2 text-xs">
                        {rate ? (
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-slate-700">{rate.text}</span>
                            {!rate.hasOwn && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-amber-50 text-amber-700 border border-amber-100" title="Belum ada periode khusus project ini untuk hari ini - masih pakai rate Default/master karyawan.">
                                Belum diatur
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center text-xs text-slate-600">{periodCount(m.manpowerId, type)} periode</td>
                      <td className="px-3 py-2 text-center">
                        <span className={cn("px-2 py-0.5 rounded-full text-[9px] font-bold uppercase", m.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600")}>
                          {m.isActive ? 'Aktif' : 'Selesai'}
                        </span>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/40">
                        <td colSpan={6} className="px-4 py-3">
                          <RatePeriodManager employeeId={m.manpowerId} role={role} project={project} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
