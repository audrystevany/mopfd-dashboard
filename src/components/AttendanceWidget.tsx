import React, { useState, useMemo, useRef } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip
} from 'recharts';
import { 
  CheckCircle2, XCircle, Search, Plus, Filter,
  ArrowLeft, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Check, X, Pencil
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role, Manpower, WarningLetter } from '../types';
import { STATUS_COLORS, COLORS } from './constants';
import { resolveHarianRate, resolveBulananRate } from '../lib/rateResolver';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import { FileDown } from 'lucide-react';

// ============================================================================
// Payroll period helpers: periode gajian TETAP tanggal 12-25 dan 26-11 (bulan
// berikutnya) - bukan bulan kalender. Semua proses generate/kelola/rekap
// mengikuti periode ini.
// ============================================================================
const PAYROLL_CUTOFFS = [12, 26];

interface PayrollPeriod {
  key: string;        // tanggal mulai periode, format YYYY-MM-DD -> id unik periode
  label: string;       // "12 - 25 Juli 2026"
  startDate: Date;
  endDate: Date;
  dates: string[];      // semua tanggal (YYYY-MM-DD) dalam periode ini, urut naik
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const formatRp = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function buildPeriod(startDate: Date, endDate: Date): PayrollPeriod {
  const dates: string[] = [];
  const cur = new Date(startDate);
  while (cur <= endDate) {
    dates.push(toDateStr(cur));
    cur.setDate(cur.getDate() + 1);
  }
  const sameMonth = startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear();
  const label = sameMonth
    ? `${startDate.getDate()} - ${endDate.getDate()} ${endDate.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`
    : `${startDate.getDate()} ${startDate.toLocaleDateString('id-ID', { month: 'short' })} - ${endDate.getDate()} ${endDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}`;
  return { key: toDateStr(startDate), label, startDate, endDate, dates };
}

function getPeriodForDate(dateStr: string): PayrollPeriod {
  const [y, m, d] = dateStr.split('-').map(Number);
  const monthIdx = m - 1;
  const candidates = PAYROLL_CUTOFFS.filter(c => c <= d);
  let startDay: number, startYear: number, startMonthIdx: number;
  if (candidates.length > 0) {
    startDay = Math.max(...candidates);
    startYear = y;
    startMonthIdx = monthIdx;
  } else {
    startDay = Math.max(...PAYROLL_CUTOFFS);
    startYear = monthIdx === 0 ? y - 1 : y;
    startMonthIdx = monthIdx === 0 ? 11 : monthIdx - 1;
  }
  const startDate = new Date(startYear, startMonthIdx, startDay);

  const idx = PAYROLL_CUTOFFS.indexOf(startDay);
  const nextIdx = (idx + 1) % PAYROLL_CUTOFFS.length;
  const nextDay = PAYROLL_CUTOFFS[nextIdx];
  let nextYear = startYear, nextMonthIdx = startMonthIdx;
  if (nextIdx <= idx) {
    nextMonthIdx += 1;
    if (nextMonthIdx > 11) { nextMonthIdx = 0; nextYear += 1; }
  }
  const nextStartDate = new Date(nextYear, nextMonthIdx, nextDay);
  const endDate = new Date(nextStartDate);
  endDate.setDate(endDate.getDate() - 1);

  return buildPeriod(startDate, endDate);
}

function shiftPeriod(period: PayrollPeriod, direction: 1 | -1): PayrollPeriod {
  if (direction === 1) {
    const nextStart = new Date(period.endDate);
    nextStart.setDate(nextStart.getDate() + 1);
    return getPeriodForDate(toDateStr(nextStart));
  }
  const prevDate = new Date(period.startDate);
  prevDate.setDate(prevDate.getDate() - 1);
  return getPeriodForDate(toDateStr(prevDate));
}

const getEmployeeType = (m: Manpower): 'Harian' | 'Bulanan' => m.employeeType ?? 'Bulanan';

const STATUS_OPTIONS: Array<'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir'> = ['Hadir', 'Standby', 'Cuti', 'Tidak Hadir'];

// Opsi jam overtime: 0 (tidak ada), lalu 1, 1.5, 2, 2.5, ... sampai 12
// Kelipatan 0.5 jam, mulai dari 0.5 (bukan 1) - sesuai satuan rate overtime
// yang emang dihitung per setengah jam.
const OVERTIME_OPTIONS: number[] = [0, ...Array.from({ length: 24 }, (_, i) => 0.5 + i * 0.5)];

const statusBadgeClass = (status: string) => cn(
  "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
  status === 'Hadir' && "bg-emerald-100 text-emerald-800",
  status === 'Standby' && "bg-purple-100 text-purple-800",
  status === 'Cuti' && "bg-amber-100 text-amber-800",
  status === 'Tidak Hadir' && "bg-rose-100 text-rose-800",
  (status === 'Dinas Luar') && "bg-blue-100 text-blue-800",
  (status === 'Sakit/Izin') && "bg-rose-100 text-rose-800"
);

// --- Status disiplin (SP/Blacklist) karyawan, ditarik dari data Surat Peringatan ---
// Dicocokkan lewat ID atau nama (fallback) - sama seperti di Database Karyawan, supaya tetap
// konek walau ID di beberapa data lama formatnya beda.
const SP_SEVERITY: Record<string, number> = { 'SP 1': 1, 'SP 2': 2, 'SP 3': 3, 'Blacklist': 4 };

const matchesManpower = (letter: WarningLetter, entity: { id: string; name: string }) =>
  letter.manpowerId === entity.id || letter.manpowerName.trim().toLowerCase() === entity.name.trim().toLowerCase();

const getActiveDisciplineStatus = (entity: { id: string; name: string }, warningLetters: WarningLetter[]): WarningLetter | null => {
  const active = warningLetters.filter(l => l.status === 'Aktif' && matchesManpower(l, entity));
  if (active.length === 0) return null;
  return [...active].sort((a, b) => (SP_SEVERITY[b.type] ?? 0) - (SP_SEVERITY[a.type] ?? 0))[0];
};

const disciplineBadgeClass = (type: string) => cn(
  "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase inline-block",
  type === 'SP 1' && "bg-amber-100 text-amber-700 border border-amber-200",
  type === 'SP 2' && "bg-orange-100 text-orange-700 border border-orange-200",
  type === 'SP 3' && "bg-rose-100 text-rose-700 border border-rose-200",
  type === 'Blacklist' && "bg-slate-900 text-white border border-slate-900"
);

// Komponen navigator periode payroll (dipakai di tab Harian, Bulanan, & Rekap)
function PeriodNavigator({ period, onChange }: { period: PayrollPeriod; onChange: (p: PayrollPeriod) => void }) {
  return (
    <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1.5">
      <button
        type="button"
        onClick={() => onChange(shiftPeriod(period, -1))}
        className="p-1 rounded hover:bg-slate-200 transition-colors"
        aria-label="Periode sebelumnya"
      >
        <ChevronLeft className="w-4 h-4 text-slate-600" />
      </button>
      <span className="text-xs font-bold text-slate-800 min-w-40 text-center">{period.label}</span>
      <button
        type="button"
        onClick={() => onChange(shiftPeriod(period, 1))}
        className="p-1 rounded hover:bg-slate-200 transition-colors"
        aria-label="Periode berikutnya"
      >
        <ChevronRight className="w-4 h-4 text-slate-600" />
      </button>
      <div className="w-px h-4 bg-slate-200 mx-0.5" />
      {/* Lompat langsung ke periode manapun (termasuk tahun-tahun sebelumnya) tanpa geser satu-satu */}
      <input
        type="date"
        value={toDateStr(period.startDate)}
        onChange={(e) => { if (e.target.value) onChange(getPeriodForDate(e.target.value)); }}
        title="Lompat ke periode lain"
        className="bg-white border border-slate-200 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
      />
    </div>
  );
}

export function AttendanceWidget({ role, detailed = false }: { role: Role; detailed?: boolean }) {
  const { manpowerList, attendanceHistory: history, setAttendanceHistory: setHistory, warningLetters, projectHistory, employees, rateHistory, salaryHistory, setEmployeeDetailTarget } = useAppContext();
  const todayStr = toDateStr(new Date());

  React.useEffect(() => {
    if (history.length === 0) {
      setHistory([{
        date: todayStr,
        records: JSON.parse(JSON.stringify(manpowerList))
      }]);
    }
  }, [history.length, manpowerList, setHistory, todayStr]);

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [projectPickerSearch, setProjectPickerSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'harian' | 'bulanan' | 'rekap'>('harian');
  const [period, setPeriod] = useState<PayrollPeriod>(() => getPeriodForDate(todayStr));
  const [expandedRekapId, setExpandedRekapId] = useState<string | null>(null);
  const [rekapType, setRekapType] = useState<'Harian' | 'Bulanan'>('Harian');

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [shiftFilter, setShiftFilter] = useState<'Semua' | 'Pagi' | 'Siang' | 'Pagi & Siang'>('Semua');
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Tipe karyawan yang sedang dikelola, ditentukan dari tab aktif (harian/bulanan)
  const activeEmployeeType: 'Harian' | 'Bulanan' = viewMode === 'bulanan' ? 'Bulanan' : 'Harian';

  const currentData = selectedDate ? history.find(h => h.date === selectedDate) : (history.length > 0 ? history[0] : null);

  // Karyawan cuma dianggap "aktif" di proyek ini pada tanggal tertentu kalau
  // ada entri Riwayat Penempatan (ProjectPlacementEntry) yang nyakup tanggal
  // itu. Kalau belum ada histori penempatan sama sekali buat orang itu di
  // proyek ini (data lama sebelum fitur ini ada), tetap ditampilkan sebagai
  // fallback biar nggak tiba-tiba "ilang" dari Absensi.
  const isActiveInProjectOnDate = (manpowerId: string, project: string, date: string): boolean => {
    const entries = projectHistory.filter((p) => p.manpowerId === manpowerId && p.project === project);
    if (entries.length === 0) return true;
    return entries.some((e) => e.dateStart <= date && (!e.dateEnd || e.dateEnd >= date));
  };

  // Saat lagi Kelola Absensi tanggal tertentu (bukan mini-widget/rekap), tampilkan
  // OTOMATIS seluruh roster karyawan proyek ini (sesuai tipe Harian/Bulanan aktif) -
  // digabung sama data yang udah pernah diisi utk tanggal itu (kalau ada). Jadi admin
  // nggak perlu tambah/hapus karyawan manual lagi - tinggal atur status per orang.
  // Roster JUGA difilter sesuai periode penugasan masing-masing karyawan, biar
  // nama karyawan yang belum mulai/udah selesai penugasannya nggak nongol.
  //
  // FIX: dulu roster-nya difilter pakai `m.project === selectedProject`, padahal
  // Manpower.project cuma nyimpen SATU proyek per karyawan. Karyawan yang megang
  // 2+ proyek sekaligus jadi CUMA nongol di absensi salah satu proyeknya aja
  // (proyek yang kebetulan tersimpan di kolom itu), ilang dari absensi proyek
  // yang lain. Sekarang keanggotaan proyek ditentukan dari projectHistory
  // (ProjectPlacementEntry, bisa banyak baris per karyawan) - bukan dari
  // manpowerList.project.
  const projectMemberIds = React.useMemo(() => {
    if (!selectedProject) return new Set<string>();
    const withHistory = new Set(projectHistory.filter((p) => p.project === selectedProject).map((p) => p.manpowerId));
    // Fallback buat data lama (sebelum fitur Riwayat Penempatan ada): karyawan
    // yang manpower.project-nya = proyek ini TAPI belum pernah punya baris
    // projectHistory sama sekali, tetap dianggap anggota proyek ini.
    manpowerList.forEach((m) => {
      if (m.project === selectedProject && !projectHistory.some((p) => p.manpowerId === m.id)) {
        withHistory.add(m.id);
      }
    });
    return withHistory;
  }, [projectHistory, manpowerList, selectedProject]);

  // Roster gabungan (anggota aktif proyek + data yang udah tersimpan) buat
  // SATU tanggal tertentu - dipakai baik di "Kelola Absensi" (currentRecords)
  // MAUPUN di ringkasan per-tanggal (periodDatesSummary), biar "Total
  // Karyawan" selalu keitung dari SELURUH anggota proyek hari itu (bukan cuma
  // yang kebetulan udah punya baris absensi tersimpan). Yang belum pernah
  // diisi otomatis dianggap "Tidak Hadir" (default), bukan nggak kehitung
  // sama sekali.
  const getRosterForDate = (date: string): Manpower[] => {
    if (!selectedProject) return [];
    const dayData = history.find(h => h.date === date);
    return manpowerList
      .filter(m => projectMemberIds.has(m.id) && getEmployeeType(m) === activeEmployeeType && isActiveInProjectOnDate(m.id, selectedProject, date))
      .map(m => {
        const override = dayData?.records.find(r => r.id === m.id && r.project === selectedProject);
        if (override) return override;
        return {
          ...m,
          project: selectedProject,
          status: 'Tidak Hadir' as const,
          shift: undefined,
          overtimeHours: 0,
          allowanceGiven: false,
        };
      });
  };

  const currentRecords = (selectedDate && selectedProject && viewMode !== 'rekap')
    ? getRosterForDate(selectedDate)
    : (currentData?.records || []).filter(m => {
        if (!selectedProject) return true;
        if (m.project !== selectedProject) return false;
        return true;
      });

  const absensiCounts: Record<string, number> = { 'Hadir': 0, 'Standby': 0, 'Cuti': 0, 'Tidak Hadir': 0 };
  currentRecords.forEach(m => {
    if (absensiCounts[m.status] !== undefined) absensiCounts[m.status]++;
  });

  // Upsert: kalau record buat orang ini di tanggal tsb belum ada di history (karena
  // tadinya cuma "virtual" dari roster), otomatis dibuatkan sekalian pas statusnya diubah.
  // Kirim satu record absensi (upsert) ke backend - dipanggil abis local
  // state di-update, biar tampilan tetap responsif nggak nunggu network dulu.
  // Kirim absensi ke backend. Return promise-nya biar pemanggil bisa nunggu
  // beneran sukses/gagal - SEBELUMNYA gagal cuma di-console.warn (nggak
  // kelihatan sama sekali di UI), jadi status/overtime/dll bisa keliatan
  // "berhasil diubah" padahal nggak pernah kesimpen ke database - dan ilang
  // lagi begitu aplikasi ditutup/dibuka ulang. Sekarang tiap handler di
  // bawah nunggu hasil promise ini dan kasih tau ADMIN kalau gagal.
  const syncAttendanceToBackend = (date: string, person: Manpower) => {
    return api.post('/api/attendance', {
        date,
        employeeId: person.id,
        name: person.name,
        role: person.role,
        project: person.project,
        employeeType: person.employeeType || null,
        status: person.status,
        shift: person.shift || null,
        overtimeHours: person.overtimeHours || 0,
        allowanceGiven: !!person.allowanceGiven,
      });
  };

  const handleStatusChange = (id: string, nextStatus: 'Hadir' | 'Standby' | 'Cuti' | 'Tidak Hadir') => {
    if (!selectedDate) return;
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    // Shift cuma relevan buat status Hadir (nentuin 50%/100% gaji harian).
    // Overtime tetap relevan buat Hadir & Standby, direset kalau Cuti/Tidak Hadir.
    const isWorking = nextStatus === 'Hadir' || nextStatus === 'Standby';
    const patch = nextStatus === 'Hadir'
      ? { status: nextStatus, shift: person.shift || 'Pagi' as const }
      : isWorking
        ? { status: nextStatus, shift: undefined }
        : { status: nextStatus, shift: undefined, overtimeHours: 0 };
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === selectedDate);
      if (idx >= 0) {
        // Match id DAN project - orang yang sama bisa punya record lain di
        // proyek lain pada tanggal yang sama, jangan sampai ketimpa.
        const exists = prev[idx].records.some(m => m.id === id && m.project === person.project);
        const records = exists
          ? prev[idx].records.map(m => (m.id === id && m.project === person.project) ? { ...m, ...patch } : m)
          : [...prev[idx].records, { ...person, ...patch }];
        const next = [...prev];
        next[idx] = { ...next[idx], records };
        return next;
      }
      return [...prev, { date: selectedDate, records: [{ ...person, ...patch }] }].sort((a, b) => b.date.localeCompare(a.date));
    });
    syncAttendanceToBackend(selectedDate, { ...person, ...patch })
      .then(() => triggerNotification(`Status berhasil diubah menjadi ${nextStatus}`))
      .catch((err) => {
        console.error('Gagal simpan absensi (status) ke backend:', err);
        triggerNotification(`GAGAL simpan ke database: ${err.message}. Coba ubah lagi.`, 'error');
      });
  };

  const handleShiftChange = (id: string, nextShift: 'Pagi' | 'Siang' | 'Pagi & Siang') => {
    if (!selectedDate) return;
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === selectedDate);
      if (idx >= 0) {
        const exists = prev[idx].records.some(m => m.id === id && m.project === person.project);
        const records = exists
          ? prev[idx].records.map(m => (m.id === id && m.project === person.project) ? { ...m, shift: nextShift } : m)
          : [...prev[idx].records, { ...person, shift: nextShift }];
        const next = [...prev];
        next[idx] = { ...next[idx], records };
        return next;
      }
      return [...prev, { date: selectedDate, records: [{ ...person, shift: nextShift }] }].sort((a, b) => b.date.localeCompare(a.date));
    });
    syncAttendanceToBackend(selectedDate, { ...person, shift: nextShift })
      .then(() => triggerNotification(`Shift berhasil diubah menjadi ${nextShift}`))
      .catch((err) => {
        console.error('Gagal simpan absensi (shift) ke backend:', err);
        triggerNotification(`GAGAL simpan ke database: ${err.message}. Coba ubah lagi.`, 'error');
      });
  };

  const handleOvertimeChange = (id: string, hours: number) => {
    if (!selectedDate) return;
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === selectedDate);
      if (idx >= 0) {
        const exists = prev[idx].records.some(m => m.id === id && m.project === person.project);
        const records = exists
          ? prev[idx].records.map(m => (m.id === id && m.project === person.project) ? { ...m, overtimeHours: hours } : m)
          : [...prev[idx].records, { ...person, overtimeHours: hours }];
        const next = [...prev];
        next[idx] = { ...next[idx], records };
        return next;
      }
      return [...prev, { date: selectedDate, records: [{ ...person, overtimeHours: hours }] }].sort((a, b) => b.date.localeCompare(a.date));
    });
    syncAttendanceToBackend(selectedDate, { ...person, overtimeHours: hours })
      .then(() => triggerNotification(`Overtime berhasil diubah menjadi ${hours} jam`))
      .catch((err) => {
        console.error('Gagal simpan absensi (overtime) ke backend:', err);
        triggerNotification(`GAGAL simpan ke database: ${err.message}. Coba ubah lagi.`, 'error');
      });
  };

  // Toggle Allowance "diberikan" buat tanggal & orang ini aja - dijumlahkan
  // ke Gaji Harian di Gaji Harian & Kasbon kalau dicentang. Nominal
  // Allowance-nya sendiri diambil dari master Database Karyawan.
  const updateAllowance = (id: string, given: boolean) => {
    if (!selectedDate) return;
    const person = currentRecords.find(m => m.id === id);
    if (!person) return;
    const patch = { allowanceGiven: given };
    setHistory(prev => {
      const idx = prev.findIndex(h => h.date === selectedDate);
      if (idx >= 0) {
        const exists = prev[idx].records.some(m => m.id === id && m.project === person.project);
        const records = exists
          ? prev[idx].records.map(m => (m.id === id && m.project === person.project) ? { ...m, ...patch } : m)
          : [...prev[idx].records, { ...person, ...patch }];
        const next = [...prev];
        next[idx] = { ...next[idx], records };
        return next;
      }
      return [...prev, { date: selectedDate, records: [{ ...person, ...patch }] }].sort((a, b) => b.date.localeCompare(a.date));
    });
    syncAttendanceToBackend(selectedDate, { ...person, ...patch })
      .catch((err) => {
        console.error('Gagal simpan absensi (allowance) ke backend:', err);
        triggerNotification(`GAGAL simpan Allowance ke database: ${err.message}. Coba ubah lagi.`, 'error');
      });
  };

  // Filtering untuk halaman Kelola Absensi
  const filteredList = currentRecords.filter(m => {
    const matchesSearch =
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "Semua" || m.status === statusFilter;
    const matchesShift = viewMode !== 'harian' || shiftFilter === 'Semua' || m.shift === shiftFilter;
    return matchesSearch && matchesStatus && matchesShift;
  });

  const total = currentRecords.length;
  const chartData = Object.entries(absensiCounts).map(([status, count]) => ({ status, count }));

  // Gabungan proyek dari manpowerList (proyek utama tiap karyawan) DAN
  // projectHistory (semua proyek yang pernah/sedang dipegang, termasuk yang
  // ke-2/ke-3 dst per karyawan) - biar proyek yang cuma jadi "penempatan
  // tambahan" seseorang tetap muncul di daftar proyek Absensi.
  const availableProjects = Array.from(new Set([
    ...manpowerList.map(m => m.project),
    ...projectHistory.map(p => p.project),
  ]));

  // Ringkasan per tanggal dalam periode terpilih, untuk tab Harian/Bulanan.
  // Selalu tampilkan semua tanggal dalam periode (walau masih 0 karyawan) - admin bisa masuk ke
  // "Kelola Absensi" tanggal manapun untuk menambahkan karyawan pada tanggal itu.
  //
  // FIX: "Total Karyawan" dulu cuma ngitung baris yang UDAH KESIMPEN di
  // absensi tanggal itu (h?.records) - jadi kalau admin belum sempat klik
  // status siapa pun di hari itu, orangnya kehitung 0 padahal dia anggota
  // aktif proyek ini hari itu. Sekarang pakai roster gabungan yang sama
  // kayak "Kelola Absensi" (getRosterForDate) - semua anggota proyek hari
  // itu SELALU kehitung di Total, terlepas dari status Hadir/Tidak
  // Hadir/dll-nya (itu bedanya cuma di kolom status, bukan di Total).
  const periodDatesSummary = useMemo(() => selectedProject ? period.dates.map(date => {
    const recs = getRosterForDate(date);
    const hadir = recs.filter(r => r.status === 'Hadir').length;
    const standby = recs.filter(r => r.status === 'Standby').length;
    const cuti = recs.filter(r => r.status === 'Cuti').length;
    const tidakHadir = recs.filter(r => r.status === 'Tidak Hadir').length;
    return { date, total: recs.length, hadir, standby, cuti, tidakHadir };
  }) : [], [selectedProject, period.dates, projectMemberIds, history]);

  // Rekap Absensi: kumpulkan seluruh karyawan (Harian & Bulanan) yang punya data di periode ini.
  // Dikelompokkan berdasarkan ID + JENIS (bukan cuma ID) - soalnya secara teori 1 orang yang sama
  // bisa punya catatan Harian di sebagian tanggal dan Bulanan di tanggal lain dalam periode yang
  // sama (kalau ditambahkan lewat tab yang beda-beda). Kalau itu terjadi, dia tetap ditampilkan
  // sebagai 2 baris terpisah (mis. "Bambang Tri - Harian" & "Bambang Tri - Bulanan") supaya hitungan
  // Hadir/Cuti/Tidak Hadir dan info Shift-nya tidak kecampur/salah tampil.
  // ------------------------------------------------------------------
  // KASBON per karyawan per periode. Disimpan lokal di komponen ini dengan
  // kunci "groupKey|tanggalAwalPeriode", jadi tiap periode punya catatan
  // kasbonnya sendiri dan nggak kecampur antar minggu/bulan.
  // ------------------------------------------------------------------
  const [kasbonMap, setKasbonMap] = React.useState<Record<string, number>>({});
  const [editKasbonKey, setEditKasbonKey] = React.useState<string | null>(null);
  const [kasbonDraft, setKasbonDraft] = React.useState('');

  const kasbonKey = (groupKey: string) => `${groupKey}|${period.dates[0] || ''}`;
  const getKasbon = (groupKey: string) => kasbonMap[kasbonKey(groupKey)] || 0;
  const simpanKasbon = (groupKey: string) => {
    const nilai = parseInt(kasbonDraft, 10) || 0;
    setKasbonMap(prev => ({ ...prev, [kasbonKey(groupKey)]: nilai }));
    setEditKasbonKey(null);
    setKasbonDraft('');
  };

  // Rate yang berlaku PADA tanggal tertentu, UNTUK PROJECT INI - lewat
  // resolver bareng (src/lib/rateResolver.ts) supaya konsisten dengan Gaji
  // Harian & Kasbon dan tab Rate di Detail Karyawan. PERBAIKAN PENTING: dulu
  // di sini rate SELALU diambil dari histori DEFAULT (project null), padahal
  // rekap ini sudah di-scope per project (`selectedProject`) - jadi rate
  // khusus project yang sudah diisi di tab Rate TIDAK PERNAH kepakai di
  // rekap ini, selalu balik ke default. Sekarang project-nya ikut dioper.
  const getRateForDate = (employeeId: string, date: string) =>
    resolveHarianRate(employees.find(x => x.id === employeeId), rateHistory, employeeId, date, selectedProject);

  // Sama kayak di atas tapi buat karyawan BULANAN - juga sekarang project-aware.
  const getSalaryRateForDate = (employeeId: string, date: string) => {
    const emp = employees.find(x => x.id === employeeId);
    const r = resolveBulananRate(emp, salaryHistory, employeeId, date.slice(0, 7), selectedProject);
    return { basicSalary: r.amount, standbyRate: r.standbyRate, overtimeRate: r.overtimeRate, allowance: r.allowance };
  };

  const rekapEmployees = useMemo(() => {
    if (!selectedProject) return [];
    const map = new Map<string, {
      groupKey: string; id: string; name: string; role: string; employeeType: 'Harian' | 'Bulanan';
      records: { date: string; status: string; shift?: string; overtimeHours?: number; allowanceGiven?: boolean }[];
    }>();
    period.dates.forEach(date => {
      const h = history.find(x => x.date === date);
      if (!h) return;
      h.records.filter(r => r.project === selectedProject).forEach(r => {
        const type = getEmployeeType(r);
        const groupKey = `${r.id}__${type}`;
        if (!map.has(groupKey)) {
          map.set(groupKey, { groupKey, id: r.id, name: r.name, role: r.role, employeeType: type, records: [] });
        }
        map.get(groupKey)!.records.push({
          date, status: r.status, shift: r.shift,
          overtimeHours: r.overtimeHours || 0,
          allowanceGiven: !!r.allowanceGiven,
        });
      });
    });
    return Array.from(map.values())
      .map(e => {
        const sortedRecords = [...e.records].sort((a, b) => a.date.localeCompare(b.date));
        const hadir = sortedRecords.filter(r => r.status === 'Hadir').length;
        const standby = sortedRecords.filter(r => r.status === 'Standby').length;
        const cuti = sortedRecords.filter(r => r.status === 'Cuti').length;
        const tidakHadir = sortedRecords.filter(r => r.status === 'Tidak Hadir').length;

        // ---- Hitung gaji periode ini, formula SAMA PERSIS dengan Gaji Harian
        // & Kasbon: shift 'Pagi & Siang' = 100% gaji harian, cuma 'Pagi' ATAU
        // 'Siang' = 50%. Standby pakai rate sendiri. Overtime per 0.5 jam.
        // Allowance cuma kalau ditandai di absensi hari itu. Rate diambil
        // sesuai TANGGAL-nya (dari Riwayat Rate), bukan rate master sekarang.
        let gajiHarian = 0, gajiStandby = 0, gajiOvertime = 0, gajiAllowance = 0;

        if (e.employeeType === 'Bulanan') {
          // Karyawan BULANAN: gaji pokok tetap flat per bulan (nggak dihitung
          // per hari hadir). Tapi Allowance, Standby, & Overtime tetap
          // dihitung PER HARI sesuai absensi - sama persis kayak karyawan
          // Harian - soalnya kolom Allowance sekarang muncul juga di absensi
          // Bulanan (dicentang per hari, bukan otomatis flat sebulan).
          const periodEndDate = period.dates[period.dates.length - 1] || sortedRecords[sortedRecords.length - 1]?.date || toDateStr(new Date());
          gajiHarian = getSalaryRateForDate(e.id, periodEndDate).basicSalary;
          sortedRecords.forEach(r => {
            const rate = getSalaryRateForDate(e.id, r.date);
            if (r.status === 'Standby') gajiStandby += rate.standbyRate;
            if ((r.status === 'Hadir' || r.status === 'Standby')) {
              if ((r.overtimeHours || 0) > 0) gajiOvertime += ((r.overtimeHours || 0) / 0.5) * rate.overtimeRate;
              if (r.allowanceGiven) gajiAllowance += rate.allowance || 0;
            }
          });
        } else {
          // Karyawan HARIAN: semuanya dihitung per hari sesuai absensi.
          sortedRecords.forEach(r => {
            const rate = getRateForDate(e.id, r.date);
            if (r.status === 'Hadir') {
              const pct = r.shift === 'Pagi & Siang' ? 1 : (r.shift === 'Pagi' || r.shift === 'Siang') ? 0.5 : 0;
              gajiHarian += (rate.dailyRate || 0) * pct;
            }
            if (r.status === 'Standby') gajiStandby += rate.standbyRate || 0;
            if ((r.status === 'Hadir' || r.status === 'Standby')) {
              if ((r.overtimeHours || 0) > 0) gajiOvertime += ((r.overtimeHours || 0) / 0.5) * (rate.overtimeRate || 0);
              if (r.allowanceGiven) gajiAllowance += rate.allowance || 0;
            }
          });
        }

        const totalGaji = gajiHarian + gajiStandby + gajiOvertime + gajiAllowance;
        const kasbon = getKasbon(e.groupKey);
        const totalBersih = totalGaji - kasbon;

        return {
          ...e, records: sortedRecords, hadir, standby, cuti, tidakHadir,
          hariTercatat: sortedRecords.length,
          gajiHarian, gajiStandby, gajiOvertime, gajiAllowance, totalGaji, kasbon, totalBersih,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.employeeType.localeCompare(b.employeeType));
  }, [selectedProject, history, period.dates, employees, rateHistory, salaryHistory, kasbonMap]);

  const rekapList = useMemo(() => rekapEmployees.filter(e => e.employeeType === rekapType), [rekapEmployees, rekapType]);

  // '' = Semua karyawan; kalau diisi, PDF cuma dicetak buat 1 orang itu
  // (dicocokkan lewat groupKey, karena id doang bisa nabrak Harian/Bulanan
  // punya orang yang sama).
  const [pdfEmployeeKey, setPdfEmployeeKey] = useState('');
  const [pdfEmployeeSearch, setPdfEmployeeSearch] = useState('');
  const [pdfPickerOpen, setPdfPickerOpen] = useState(false);
  const pdfSearchResults = useMemo(
    () => rekapList.filter((e) => e.name.toLowerCase().includes(pdfEmployeeSearch.toLowerCase())),
    [rekapList, pdfEmployeeSearch]
  );

  // ---- Cetak Rekap Absensi & Gaji jadi PDF - langsung dari project & periode
  // yang lagi aktif dilihat di layar ini (nggak perlu pilih ulang). ----
  const [isGeneratingRekapPdf, setIsGeneratingRekapPdf] = useState(false);
  const rekapPdfRef = useRef<HTMLDivElement>(null);

  const pdfRekapList = useMemo(
    () => pdfEmployeeKey ? rekapList.filter(e => e.groupKey === pdfEmployeeKey) : rekapList,
    [rekapList, pdfEmployeeKey]
  );

  const handleDownloadRekapPdf = async () => {
    if (!rekapPdfRef.current) return;
    setIsGeneratingRekapPdf(true);
    try {
      if ((document as any).fonts?.ready) await (document as any).fonts.ready;
      const canvas = await html2canvas(rekapPdfRef.current, {
        scale: 2, useCORS: true, backgroundColor: '#ffffff',
        windowWidth: rekapPdfRef.current.scrollWidth, windowHeight: rekapPdfRef.current.scrollHeight,
      });
      const img = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      if (imgHeight <= pageHeight) {
        pdf.addImage(img, 'PNG', 0, 0, pageWidth, imgHeight);
      } else {
        let heightLeft = imgHeight;
        let position = 0;
        pdf.addImage(img, 'PNG', 0, position, pageWidth, imgHeight);
        heightLeft -= pageHeight;
        while (heightLeft > 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(img, 'PNG', 0, position, pageWidth, imgHeight);
          heightLeft -= pageHeight;
        }
      }
      const namaBagian = pdfEmployeeKey ? (pdfRekapList[0]?.name || 'Karyawan') : 'Semua-Karyawan';
      pdf.save(`Rekap-Absensi-${rekapType}-${selectedProject}-${period.key}-${namaBagian}.pdf`);
    } catch (err) {
      console.error('Gagal membuat PDF rekap absensi:', err);
      alert('Gagal membuat PDF. Buka console browser (F12) untuk detail errornya.');
    } finally {
      setIsGeneratingRekapPdf(false);
    }
  };

  if (!detailed) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="mb-0">Monitoring Kegiatan & Absensi</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Update: {currentData ? new Date(currentData.date).toLocaleDateString('id-ID') : 'N/A'}</span>
          </div>
          <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">Summary</span>
        </div>
        <div className="h-64 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="count"
                nameKey="status"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status as keyof typeof STATUS_COLORS] || COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip formatter={(value) => `${value} orang`} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4">
          {chartData.map(item => (
            <div key={item.status} className="flex justify-between text-sm">
              <span className="flex items-center">
                <span
                  className="w-3 h-3 rounded-full mr-2"
                  style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }}
                />
                {item.status}
              </span>
              <span className="font-semibold">{item.count}</span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  // Detailed Module view rendering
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

      {selectedProject === null ? (
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="mb-0">Manajemen Absensi Proyek</CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Pilih Proyek Untuk Mengelola Absensi</span>
            </div>
          </div>

          <div className="relative max-w-sm mb-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={projectPickerSearch}
              onChange={(e) => setProjectPickerSearch(e.target.value)}
              placeholder="Cari nama proyek..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
            />
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Proyek</th>
                  <th className="py-3 px-4 text-center">Total Karyawan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {availableProjects.filter(p => p.toLowerCase().includes(projectPickerSearch.toLowerCase())).map(p => {
                  // Sama kayak fix headcount di Modul Proyek - hitung dari
                  // penempatan aktif (projectHistory), bukan manpowerList.project,
                  // supaya karyawan yang megang proyek ini SEKALIGUS proyek lain
                  // tetap kehitung di sini.
                  const count = new Set(projectHistory.filter(ph => ph.project === p && ph.isActive).map(ph => ph.manpowerId)).size
                    || manpowerList.filter(m => m.project === p).length;
                  return (
                    <tr key={p} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{p}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{count} org</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setSelectedProject(p);
                            setViewMode('harian');
                            setPeriod(getPeriodForDate(todayStr));
                            setExpandedRekapId(null);
                            setRekapType('Harian');
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Lihat Absensi
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="mb-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <button
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
              >
                <ArrowLeft className="w-3 h-3" />
                Kembali ke Daftar Proyek
              </button>
              <CardTitle className="mb-0">
                {viewMode === 'harian' && `Absensi Harian - ${selectedProject}`}
                {viewMode === 'bulanan' && `Absensi Bulanan - ${selectedProject}`}
                {viewMode === 'rekap' && `Rekap Absensi - ${selectedProject}`}
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
                {viewMode === 'rekap' ? 'Lihat Hasil Absensi Berdasarkan Periode Payroll' : 'Karyawan ' + activeEmployeeType + ' - Periode Payroll'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Toggle Harian / Bulanan / Rekap */}
              <div className="flex items-center bg-slate-100 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => { setViewMode('harian'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Harian
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('bulanan'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Absensi Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => { setViewMode('rekap'); setSelectedDate(null); }}
                  className={cn(
                    "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                    viewMode === 'rekap' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Rekap Absensi
                </button>
              </div>
            </div>
          </div>

          {/* Navigator periode payroll (tidak ada tombol generate/tambah di sini - itu ada di dalam dropdown Kelola Absensi per tanggal) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-5">
            <PeriodNavigator period={period} onChange={(p) => { setPeriod(p); setSelectedDate(null); }} />
            {viewMode !== 'rekap' && (
              <span className="text-[10px] text-slate-400 font-medium">Klik "Kelola Absensi" pada tanggal tertentu untuk buka/tutup detail hari itu langsung di sini.</span>
            )}
          </div>

          {viewMode !== 'rekap' ? (
            /* ================= Tab Harian / Bulanan: ringkasan per tanggal + dropdown Kelola Absensi inline ================= */
            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-center">Total Karyawan</th>
                    <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                    <th className="py-3 px-4 text-center text-purple-600">Standby</th>
                    <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                    <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-medium divide-y divide-slate-100">
                  {periodDatesSummary.map(d => {
                    const isOpen = selectedDate === d.date;
                    return (
                      <React.Fragment key={d.date}>
                        <tr className={cn("hover:bg-slate-50/50 transition-colors", isOpen && "bg-blue-50/40")}>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">
                            {new Date(d.date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-700">{d.total}</td>
                          <td className="py-3 px-4 text-center font-bold text-emerald-600">{d.hadir}</td>
                          <td className="py-3 px-4 text-center font-bold text-purple-600">{d.standby}</td>
                          <td className="py-3 px-4 text-center font-bold text-amber-600">{d.cuti}</td>
                          <td className="py-3 px-4 text-center font-bold text-rose-600">{d.tidakHadir}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => {
                                if (isOpen) {
                                  setSelectedDate(null);
                                } else {
                                  setSelectedDate(d.date);
                                  setSearchQuery(""); setStatusFilter("Semua"); setShiftFilter("Semua");
                                }
                              }}
                              className={cn(
                                "inline-flex items-center gap-1 px-3 py-1.5 rounded text-[10px] font-bold transition-colors",
                                isOpen ? "bg-slate-900 text-white hover:bg-slate-800" : "bg-blue-600 text-white hover:bg-blue-700"
                              )}
                            >
                              {isOpen ? <>Tutup <ChevronUp className="w-3 h-3" /></> : <>Kelola Absensi <ChevronDown className="w-3 h-3" /></>}
                            </button>
                          </td>
                        </tr>

                        {isOpen && (
                          <tr>
                            <td colSpan={7} className="p-0 bg-slate-50/60">
                              <div className="p-4">
                                {/* Ringkasan singkat status kehadiran hari ini */}
                                <div className="flex flex-wrap items-center gap-3 mb-3">
                                  {chartData.map(item => (
                                    <span key={item.status} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full"
                                        style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }}
                                      />
                                      {item.status}: <span className="text-slate-900">{item.count}</span>
                                    </span>
                                  ))}
                                </div>

                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-3">
                                  <div className="relative w-full sm:max-w-xs">
                                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                    <input
                                      type="text"
                                      placeholder="Cari nama, ID, jabatan..."
                                      value={searchQuery}
                                      onChange={(e) => setSearchQuery(e.target.value)}
                                      className="pl-9 pr-4 py-1.5 w-full bg-white border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
                                    />
                                  </div>

                                  <div className="flex items-center gap-2 w-full sm:w-auto">
                                    {viewMode === 'harian' && (
                                      <div className="flex items-center space-x-1.5">
                                        <Filter className="w-3.5 h-3.5 text-slate-400 hidden xs:block" />
                                        <select
                                          value={shiftFilter}
                                          onChange={(e) => setShiftFilter(e.target.value as any)}
                                          className="bg-white border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                                        >
                                          <option value="Semua">Semua Shift</option>
                                          <option value="Pagi">Pagi</option>
                                          <option value="Siang">Siang</option>
                                          <option value="Pagi & Siang">Pagi & Siang</option>
                                        </select>
                                      </div>
                                    )}
                                    <select
                                      value={statusFilter}
                                      onChange={(e) => setStatusFilter(e.target.value)}
                                      className="bg-white border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                                    >
                                      <option value="Semua">Semua Status</option>
                                      <option value="Hadir">Hadir</option>
                                      <option value="Standby">Standby</option>
                                      <option value="Cuti">Cuti</option>
                                      <option value="Tidak Hadir">Tidak Hadir</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                                  <table className="w-full text-left border-collapse">
                                    <thead>
                                      <tr className="bg-slate-100 border-b border-slate-200 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2.5 px-3">ID</th>
                                        <th className="py-2.5 px-3">Nama Manpower</th>
                                        <th className="py-2.5 px-3">Role</th>
                                        {viewMode === 'harian' && <th className="py-2.5 px-3 text-center">Shift</th>}
                                        <th className="py-2.5 px-3 text-center">Status</th>
                                        <th className="py-2.5 px-3 text-center">Overtime</th>
                                        <th className="py-2.5 px-3 text-center">Allowance</th>
                                      </tr>
                                    </thead>
                                    <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                                      {filteredList.length === 0 ? (
                                        <tr>
                                          <td colSpan={viewMode === 'harian' ? 7 : 6} className="py-8 text-center text-slate-400 font-medium">
                                            Belum ada karyawan {activeEmployeeType.toLowerCase()} yang terdaftar di proyek ini.
                                          </td>
                                        </tr>
                                      ) : (
                                        filteredList.map((m) => {
                                          const isWorking = m.status === 'Hadir' || m.status === 'Standby';
                                          return (
                                          <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="py-2 px-3 font-mono font-bold text-slate-400 text-[10px]">{m.id}</td>
                                            <td className="py-2 px-3">
                                              <button onClick={() => setEmployeeDetailTarget(m.id)} className="font-bold text-slate-800 block hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{m.name}</button>
                                              {(() => {
                                                const discipline = getActiveDisciplineStatus(m, warningLetters);
                                                return discipline ? (
                                                  <span className={cn(disciplineBadgeClass(discipline.type), "mt-1")}>{discipline.type}</span>
                                                ) : null;
                                              })()}
                                            </td>
                                            <td className="py-2 px-3">
                                              <span className="text-slate-700 block">{m.role}</span>
                                            </td>
                                            {viewMode === 'harian' && (
                                              <td className="py-2 px-3 text-center">
                                                {m.status === 'Hadir' ? (
                                                  <select
                                                    value={m.shift || 'Pagi'}
                                                    onChange={(e) => handleShiftChange(m.id, e.target.value as 'Pagi' | 'Siang' | 'Pagi & Siang')}
                                                    className="px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm bg-slate-100 text-slate-600"
                                                  >
                                                    <option value="Pagi">Pagi</option>
                                                    <option value="Siang">Siang</option>
                                                    <option value="Pagi & Siang">Pagi & Siang</option>
                                                  </select>
                                                ) : (
                                                  <span className="text-slate-300">-</span>
                                                )}
                                              </td>
                                            )}
                                            <td className="py-2 px-3 text-center">
                                              <select
                                                value={m.status}
                                                onChange={(e) => handleStatusChange(m.id, e.target.value as any)}
                                                className={cn(
                                                  "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                                                  m.status === 'Hadir' && "bg-emerald-100 text-emerald-800",
                                                  m.status === 'Standby' && "bg-purple-100 text-purple-800",
                                                  m.status === 'Cuti' && "bg-amber-100 text-amber-800",
                                                  m.status === 'Tidak Hadir' && "bg-rose-100 text-rose-800"
                                                )}
                                              >
                                                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                                              </select>
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                              {isWorking ? (
                                                <select
                                                  value={m.overtimeHours || 0}
                                                  onChange={(e) => handleOvertimeChange(m.id, parseFloat(e.target.value))}
                                                  className={cn(
                                                    "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                                                    (m.overtimeHours || 0) > 0 ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-500"
                                                  )}
                                                >
                                                  {OVERTIME_OPTIONS.map(h => (
                                                    <option key={h} value={h}>{h === 0 ? '0 (Tidak ada)' : `${h} jam`}</option>
                                                  ))}
                                                </select>
                                              ) : (
                                                <span className="text-slate-300">-</span>
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-center">
                                                {isWorking ? (
                                                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                                    <input
                                                      type="checkbox"
                                                      checked={!!m.allowanceGiven}
                                                      onChange={(e) => updateAllowance(m.id, e.target.checked)}
                                                      className="w-3.5 h-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                                    />
                                                    <span className={cn("text-[10px] font-bold", m.allowanceGiven ? "text-amber-700" : "text-slate-400")}>
                                                      {m.allowanceGiven ? 'Diberikan' : 'Tidak'}
                                                    </span>
                                                  </label>
                                                ) : (
                                                  <span className="text-slate-300">-</span>
                                                )}
                                              </td>
                                          </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400 font-mono font-medium">
                                  <span>Menampilkan {filteredList.length} dari {currentRecords.length} manpower</span>
                                  <span>Live Sync Active</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* ================= Tab Rekap Absensi: ringkasan per karyawan ================= */
            <div className="space-y-4">
              {/* Toggle Rekap Harian / Bulanan */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit">
                  <button
                    type="button"
                    onClick={() => { setRekapType('Harian'); setExpandedRekapId(null); setPdfEmployeeKey(''); setPdfEmployeeSearch(''); }}
                    className={cn(
                      "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                      rekapType === 'Harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    Rekap Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRekapType('Bulanan'); setExpandedRekapId(null); setPdfEmployeeKey(''); setPdfEmployeeSearch(''); }}
                    className={cn(
                      "px-3 py-1.5 text-[10px] font-bold rounded-md transition-colors",
                      rekapType === 'Bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    Rekap Bulanan
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Cari nama... (kosongkan = Semua)"
                      value={pdfEmployeeSearch}
                      onChange={(e) => { setPdfEmployeeSearch(e.target.value); setPdfEmployeeKey(''); setPdfPickerOpen(true); }}
                      onFocus={() => setPdfPickerOpen(true)}
                      onBlur={() => setTimeout(() => setPdfPickerOpen(false), 150)}
                      className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none w-48"
                    />
                    {pdfPickerOpen && (
                      <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg">
                        <button
                          type="button"
                          onMouseDown={() => { setPdfEmployeeKey(''); setPdfEmployeeSearch(''); setPdfPickerOpen(false); }}
                          className={cn("w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition-colors font-bold", !pdfEmployeeKey ? "bg-blue-50 text-blue-700" : "text-slate-700")}
                        >
                          Semua Karyawan
                        </button>
                        {pdfSearchResults.length === 0 ? (
                          <p className="text-[10px] text-slate-400 px-3 py-2">Nggak ketemu nama itu di rekap ini.</p>
                        ) : (
                          pdfSearchResults.map((e) => (
                            <button
                              type="button"
                              key={e.groupKey}
                              onMouseDown={() => { setPdfEmployeeKey(e.groupKey); setPdfEmployeeSearch(e.name); setPdfPickerOpen(false); }}
                              className={cn("w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition-colors", pdfEmployeeKey === e.groupKey ? "bg-blue-50 font-bold text-blue-700" : "text-slate-700")}
                            >
                              {e.name} <span className="text-slate-400">- {e.role}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadRekapPdf}
                    disabled={pdfRekapList.length === 0 || isGeneratingRekapPdf}
                    className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white text-slate-700 hover:text-blue-700 text-xs font-bold rounded-lg transition-colors shadow-sm"
                  >
                    <FileDown className="w-3.5 h-3.5" /> {isGeneratingRekapPdf ? 'Membuat PDF...' : 'Cetak PDF'}
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Nama Karyawan</th>
                      <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                      <th className="py-3 px-4 text-center text-purple-600">Standby</th>
                      <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                      <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                      <th className="py-3 px-4 text-right">{rekapType === 'Bulanan' ? 'Gaji Pokok' : 'Gaji'}</th>
                      <th className="py-3 px-4 text-right">Allowance</th>
                      <th className="py-3 px-4 text-right">Overtime</th>
                      <th className="py-3 px-4 text-right">Kasbon</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-medium divide-y divide-slate-100">
                    {rekapEmployees.filter(e => e.employeeType === rekapType).length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-10 text-center text-slate-400">
                          Belum ada data absensi {rekapType} untuk periode {period.label}. Generate terlebih dahulu di menu Absensi {rekapType}.
                        </td>
                      </tr>
                    ) : (
                      rekapEmployees.filter(e => e.employeeType === rekapType).map(e => (
                        <React.Fragment key={e.groupKey}>
                          <tr className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{e.id}</td>
                            <td className="py-3 px-4">
                              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                {e.name}
                                {(() => {
                                  const discipline = getActiveDisciplineStatus(e, warningLetters);
                                  return discipline ? <span className={disciplineBadgeClass(discipline.type)}>{discipline.type}</span> : null;
                                })()}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-bold text-emerald-600">{e.hadir}</td>
                            <td className="py-3 px-4 text-center font-bold text-purple-600">{e.standby}</td>
                            <td className="py-3 px-4 text-center font-bold text-amber-600">{e.cuti}</td>
                            <td className="py-3 px-4 text-center font-bold text-rose-600">{e.tidakHadir}</td>
                            <>
                              {/* Gaji = pokok/harian + standby SAJA (Overtime & Allowance
                                  dipisah di kolomnya sendiri masing-masing) */}
                              <td className="py-3 px-4 text-right font-mono text-slate-700" title={`Harian ${formatRp(e.gajiHarian)} + Standby ${formatRp(e.gajiStandby)}`}>
                                {formatRp(e.gajiHarian + e.gajiStandby)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-amber-600">{formatRp(e.gajiAllowance)}</td>
                              <td className="py-3 px-4 text-right font-mono text-blue-600">{formatRp(e.gajiOvertime)}</td>
                              <td className="py-3 px-4 text-right">
                                {editKasbonKey === e.groupKey ? (
                                  <div className="flex items-center justify-end gap-1">
                                    <CurrencyInput
                                      autoFocus
                                      value={kasbonDraft}
                                      onChange={setKasbonDraft}
                                      onKeyDown={(ev) => { if (ev.key === 'Enter') simpanKasbon(e.groupKey); if (ev.key === 'Escape') setEditKasbonKey(null); }}
                                      className="w-24 bg-white border border-blue-300 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                                    />
                                    <button onClick={() => simpanKasbon(e.groupKey)} className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded" title="Simpan">
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button onClick={() => setEditKasbonKey(null)} className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded" title="Batal">
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => { setEditKasbonKey(e.groupKey); setKasbonDraft(String(e.kasbon || '')); }}
                                    className="inline-flex items-center gap-1 font-mono text-rose-600 hover:bg-rose-50 px-2 py-1 rounded transition-colors"
                                    title="Klik untuk isi/ubah kasbon"
                                  >
                                    {e.kasbon > 0 ? `- ${formatRp(e.kasbon)}` : <span className="text-slate-300">isi kasbon</span>}
                                    <Pencil className="w-3 h-3 text-slate-300" />
                                  </button>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatRp(e.totalBersih)}</td>
                            </>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setExpandedRekapId(expandedRekapId === e.groupKey ? null : e.groupKey)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                              >
                                {expandedRekapId === e.groupKey ? (
                                  <>Tutup Detail <ChevronUp className="w-3 h-3" /></>
                                ) : (
                                  <>Lihat Detail <ChevronDown className="w-3 h-3" /></>
                                )}
                              </button>
                            </td>
                          </tr>
                          {expandedRekapId === e.groupKey && (
                            <tr>
                              <td colSpan={12} className="p-0 bg-slate-50/60">
                                <div className="p-3">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                                    Rincian Absensi - {e.name} ({e.employeeType}, {e.hariTercatat} hari tercatat, total {e.records.reduce((s, r) => s + (r.overtimeHours || 0), 0)} jam overtime)
                                  </span>
                                  <div className="overflow-x-auto">
                                  <table className="w-full min-w-125 text-left border-collapse border border-slate-100 rounded-lg overflow-hidden bg-white">
                                    <thead>
                                      <tr className="bg-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                        <th className="py-2 px-3">Tanggal</th>
                                        {e.employeeType === 'Harian' && <th className="py-2 px-3">Shift</th>}
                                        <th className="py-2 px-3 text-center">Status</th>
                                        <th className="py-2 px-3 text-center">Allowance</th>
                                        <th className="py-2 px-3 text-center">Overtime</th>
                                        <th className="py-2 px-3 text-right">Upah Overtime</th>
                                      </tr>
                                    </thead>
                                    <tbody className="text-[11px] font-medium divide-y divide-slate-100">
                                      {e.records.map(r => (
                                        <tr key={r.date} className="hover:bg-slate-50/50 transition-colors">
                                          <td className="py-2 px-3 font-mono font-bold text-slate-800">
                                            {new Date(r.date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                          </td>
                                          {e.employeeType === 'Harian' && (
                                            <td className="py-2 px-3">
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">{r.shift}</span>
                                            </td>
                                          )}
                                          <td className="py-2 px-3 text-center">
                                            <span className={statusBadgeClass(r.status)}>{r.status}</span>
                                          </td>
                                          <td className="py-2 px-3 text-center">
                                            {r.allowanceGiven ? (
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700">Diberikan</span>
                                            ) : (
                                              <span className="text-slate-300">-</span>
                                            )}
                                          </td>
                                          <td className="py-2 px-3 text-center">
                                            {(r.overtimeHours || 0) > 0 ? (
                                              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-700">
                                                {r.overtimeHours} jam
                                              </span>
                                            ) : (
                                              <span className="text-slate-300">-</span>
                                            )}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono text-blue-600">
                                            {(r.overtimeHours || 0) > 0
                                              ? formatRp(((r.overtimeHours || 0) / 0.5) * (
                                                  e.employeeType === 'Bulanan'
                                                    ? getSalaryRateForDate(e.id, r.date).overtimeRate
                                                    : (getRateForDate(e.id, r.date).overtimeRate || 0)
                                                ))
                                              : <span className="text-slate-300">-</span>}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                  {rekapEmployees.filter(e => e.employeeType === rekapType).length > 0 && (() => {
                    const list = rekapEmployees.filter(e => e.employeeType === rekapType);
                    const tGaji = list.reduce((s, e) => s + e.gajiHarian + e.gajiStandby, 0);
                    const tAllowance = list.reduce((s, e) => s + e.gajiAllowance, 0);
                    const tOt = list.reduce((s, e) => s + e.gajiOvertime, 0);
                    const tKasbon = list.reduce((s, e) => s + e.kasbon, 0);
                    const tBersih = list.reduce((s, e) => s + e.totalBersih, 0);
                    return (
                      <tfoot>
                        <tr className="bg-slate-50 border-t-2 border-slate-200 text-xs font-bold">
                          <td className="py-3 px-4 text-slate-600" colSpan={6}>TOTAL KESELURUHAN ({list.length} karyawan)</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-800">{formatRp(tGaji)}</td>
                          <td className="py-3 px-4 text-right font-mono text-amber-600">{formatRp(tAllowance)}</td>
                          <td className="py-3 px-4 text-right font-mono text-blue-700">{formatRp(tOt)}</td>
                          <td className="py-3 px-4 text-right font-mono text-rose-600">{tKasbon > 0 ? `- ${formatRp(tKasbon)}` : formatRp(0)}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700">{formatRp(tBersih)}</td>
                          <td className="py-3 px-4" />
                        </tr>
                      </tfoot>
                    );
                  })()}
                </table>
              </div>
              <span className="text-[9px] text-slate-400 font-medium block">*Rekap hanya menampilkan data yang sudah di-generate pada menu Absensi Harian/Bulanan, tidak membuat data baru. Karyawan HARIAN: gaji dihitung dari absensi (shift Pagi&Siang = gaji harian penuh, cuma Pagi atau Siang saja = 50%) + Standby + Allowance. Karyawan BULANAN: gaji pokok & allowance bersifat tetap per bulan, sedangkan Standby & Overtime tetap dihitung dari absensi. Kasbon diisi manual per periode dengan mengklik kolomnya.</span>
            </div>
          )}
        </Card>
      )}

      {/* Template PDF Rekap Absensi - dirender di luar layar (bukan
          display:none, biar html2canvas tetap bisa ngukur & nge-capture
          layout-nya), ngikutin project/periode/tab yang lagi aktif. */}
      {selectedProject && (
        <div style={{ position: 'fixed', top: 0, left: '-99999px', width: '780px' }}>
          <div ref={rekapPdfRef} className="bg-white p-8" style={{ fontFamily: 'sans-serif' }}>
            <div className="text-center mb-6 pb-4 border-b-2 border-slate-800">
              <h1 className="text-lg font-bold text-slate-900">REKAP ABSENSI & GAJI {rekapType.toUpperCase()}</h1>
              <p className="text-xs text-slate-600 mt-1">Project: <b>{selectedProject}</b></p>
              <p className="text-xs text-slate-600">Periode: <b>{period.label}</b></p>
              <p className="text-[10px] text-slate-400 mt-1">Dicetak pada {toDateStr(new Date())}</p>
            </div>

            {pdfRekapList.map((e) => (
              <div key={e.groupKey} className="mb-6" style={{ breakInside: 'avoid' }}>
                <h3 className="text-xs font-bold text-slate-800 bg-slate-100 px-2 py-1.5 rounded">{e.name} <span className="font-normal text-slate-500">- {e.role} ({e.employeeType})</span></h3>
                <table className="w-full text-[10px] mt-1.5">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-500">
                      <th className="text-left py-1 font-bold uppercase">Tanggal</th>
                      <th className="text-left py-1 font-bold uppercase">Shift</th>
                      <th className="text-left py-1 font-bold uppercase">Status</th>
                      <th className="text-right py-1 font-bold uppercase">Overtime (Jam)</th>
                      <th className="text-center py-1 font-bold uppercase">Allowance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.records.map((r) => (
                      <tr key={r.date} className="border-b border-slate-100">
                        <td className="py-1 text-slate-700">{r.date}</td>
                        <td className="py-1 text-slate-700">{r.shift || '-'}</td>
                        <td className="py-1 text-slate-700">{r.status}</td>
                        <td className="py-1 text-right text-slate-700">{r.overtimeHours || 0}</td>
                        <td className="py-1 text-center text-slate-700">{r.allowanceGiven ? 'Ya' : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <table className="w-full text-[10px] mt-1.5 border-t-2 border-slate-400">
                  <tbody>
                    <tr className="font-bold">
                      <td className="py-1.5 text-slate-800">{e.employeeType === 'Bulanan' ? 'Gaji Pokok' : 'Gaji Harian'}: {formatRp(e.gajiHarian)}</td>
                      <td className="py-1.5 text-slate-800 text-right">Standby: {formatRp(e.gajiStandby)}</td>
                      <td className="py-1.5 text-slate-800 text-right">Overtime: {formatRp(e.gajiOvertime)}</td>
                      <td className="py-1.5 text-slate-800 text-right">Allowance: {formatRp(e.gajiAllowance)}</td>
                      <td className="py-1.5 text-rose-700 text-right">Kasbon: -{formatRp(e.kasbon)}</td>
                      <td className="py-1.5 text-blue-700 text-right">Total Bersih: {formatRp(e.totalBersih)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}

            <div className="mt-4 pt-3 border-t-2 border-slate-800 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-800">TOTAL KESELURUHAN ({pdfRekapList.length} karyawan)</span>
              <span className="text-sm font-bold text-blue-700">
                {formatRp(pdfRekapList.reduce((s, e) => s + e.totalBersih, 0))}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}