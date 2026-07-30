import React, { useEffect, useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import {
  ArrowLeft, ChevronRight, Users, Briefcase, TrendingUp, Activity,
  Search, Download, FileSpreadsheet, RefreshCw, ChevronLeft
} from 'lucide-react';
import jsPDF from 'jspdf';
import { Card, CardTitle } from './Card';
import { cn } from '../lib/utils';
import { useAppContext } from '../store';
import { Role } from '../types';

// ============================================================================
// DATA LAYER
// Roster (nama, jabatan) diambil dari manpowerList context yang sudah nyata,
// difilter ke proyek yang sedang dilihat - bukan orang fiktif terpisah.
// Yang masih simulasi cuma lapisan "histori kehadiran harian 400 hari
// terakhir" (siapa hadir/izin/sakit/alpha/cuti, shift apa, di tanggal apa) -
// karena attendanceHistory asli baru terisi sebatas periode yang sudah
// di-generate admin. Struktur DailyRecord sengaja dibuat mirip record
// absensi asli supaya nanti gampang diganti ke data betulan tanpa mengubah
// komponen di bawah ini.
// ============================================================================

function mulberry32(seed: number) {
  let t = seed;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const addMonths = (d: Date, n: number) => { const c = new Date(d); c.setMonth(c.getMonth() + n); return c; };
const daysInMonth = (year: number, monthIdx0: number) => new Date(year, monthIdx0 + 1, 0).getDate();
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_NAMES_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SHIFTS: Array<'Pagi' | 'Siang' | 'Malam'> = ['Pagi', 'Siang', 'Malam'];

type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha' | 'Cuti';
const STATUS_LIST: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpha', 'Cuti'];
const STATUS_COLORS: Record<AttendanceStatus, string> = {
  Hadir: '#16a34a',   // emerald-600
  Izin: '#2563eb',    // blue-600
  Sakit: '#f59e0b',   // amber-500
  Alpha: '#e11d48',   // rose-600
  Cuti: '#64748b',    // slate-500
};

interface RosterPerson {
  id: string;
  name: string;
  role: string;
}

interface DailyRecord {
  id: string;
  personId: string;
  name: string;
  role: string;
  shift: 'Pagi' | 'Siang' | 'Malam';
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  mandayValue: number; // 1 kalau Hadir, 0 kalau tidak
}

const TODAY = new Date();
const TODAY_STR = toDateStr(TODAY);
const POOL_DAYS = 400;

function buildDailyPool(roster: RosterPerson[], seed: number): DailyRecord[] {
  if (roster.length === 0) return [];
  const rand = mulberry32(seed);
  const pool: DailyRecord[] = [];
  for (let i = POOL_DAYS - 1; i >= 0; i--) {
    const date = addDays(TODAY, -i);
    const dateStr = toDateStr(date);
    roster.forEach((person) => {
      const r = rand();
      // ~86% Hadir hari kerja biasa, sisanya terbagi ke Izin/Sakit/Alpha/Cuti
      let status: AttendanceStatus;
      if (r < 0.86) status = 'Hadir';
      else if (r < 0.91) status = 'Izin';
      else if (r < 0.95) status = 'Sakit';
      else if (r < 0.98) status = 'Alpha';
      else status = 'Cuti';
      pool.push({
        id: `${dateStr}-${person.id}`,
        personId: person.id,
        name: person.name,
        role: person.role,
        shift: SHIFTS[Math.floor(rand() * SHIFTS.length)],
        date: dateStr,
        status,
        mandayValue: status === 'Hadir' ? 1 : 0,
      });
    });
  }
  return pool;
}

type FilterType = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface TrendPoint {
  label: string;
  mandays: number;
}

interface PeriodRow {
  id: string;
  period: string;
  headcount: number;
  totalMandays: number;
  attendance: number; // %
  utilisasi: number;  // %
  rangeStart: string;
  rangeEnd: string;
}

const getISOWeekString = (d: Date): string => {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${pad2(weekNo)}`;
};

const isoWeekToMonday = (isoWeekStr: string): Date => {
  const [yearStr, weekStr] = isoWeekStr.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekStr, 10);
  const simple = new Date(year, 0, 1 + (week - 1) * 7);
  const dow = simple.getDay();
  const monday = new Date(simple);
  if (dow <= 4) monday.setDate(simple.getDate() - dow + 1);
  else monday.setDate(simple.getDate() + 8 - dow);
  return monday;
};

const entriesInRange = (pool: DailyRecord[], start: string, end: string) => pool.filter((e) => e.date >= start && e.date <= end);
const uniquePeople = (entries: DailyRecord[]) => new Set(entries.map((e) => e.personId)).size;

function summarize(entries: DailyRecord[], headcount: number, days: number): { totalMandays: number; attendance: number; utilisasi: number } {
  const totalMandays = entries.filter((e) => e.status === 'Hadir').length;
  const totalSlots = Math.max(1, headcount * days);
  const attendance = Math.round((totalMandays / totalSlots) * 1000) / 10;
  const utilizedCount = entries.filter((e) => e.status === 'Hadir' || e.status === 'Cuti' || e.status === 'Izin').length;
  const utilisasi = Math.min(100, Math.round((utilizedCount / totalSlots) * 1000) / 10);
  return { totalMandays, attendance, utilisasi };
}

// ============================================================================
// PDF / CSV EXPORT HELPERS (client-side, sederhana - tidak butuh backend)
// ============================================================================
function exportRowsToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function exportRowsToPDF(title: string, headers: string[], rows: (string | number)[][]) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 14, 15);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Diunduh: ${new Date().toLocaleString('id-ID')}`, 14, 21);

  const startY = 28;
  const colWidth = 270 / headers.length;
  let y = startY;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  headers.forEach((h, i) => doc.text(String(h), 14 + i * colWidth, y));
  doc.line(14, y + 2, 14 + colWidth * headers.length, y + 2);
  y += 7;

  doc.setFont('helvetica', 'normal');
  rows.forEach((row) => {
    if (y > 190) {
      doc.addPage();
      y = startY;
    }
    row.forEach((val, i) => doc.text(String(val), 14 + i * colWidth, y));
    y += 6;
  });

  doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

// ============================================================================
// COMPONENT
// ============================================================================
export function MandaysSiteDetailWidget({
  role,
  projectName,
  onBack,
}: {
  role: Role;
  projectName: string;
  onBack: () => void;
}) {
  const { manpowerList } = useAppContext();

  const roster: RosterPerson[] = useMemo(
    () => manpowerList.filter((m) => m.project === projectName).map((m) => ({ id: m.id, name: m.name, role: m.role })),
    [manpowerList, projectName]
  );

  const pool = useMemo(() => buildDailyPool(roster, 42 + projectName.length * 97), [roster, projectName]);
  const headcount = roster.length;

  // --------------------------------------------------------------------
  // STATE: filter periode
  // --------------------------------------------------------------------
  const [filterType, setFilterType] = useState<FilterType>('monthly');
  const [dailyDate, setDailyDate] = useState(TODAY_STR);
  const [weeklyWeek, setWeeklyWeek] = useState(getISOWeekString(TODAY));
  const [monthlyMonth, setMonthlyMonth] = useState(`${TODAY.getFullYear()}-${pad2(TODAY.getMonth() + 1)}`);
  const [yearlyYear, setYearlyYear] = useState(String(TODAY.getFullYear()));
  const [customStart, setCustomStart] = useState(toDateStr(addDays(TODAY, -13)));
  const [customEnd, setCustomEnd] = useState(TODAY_STR);

  // --------------------------------------------------------------------
  // STATE: loading skeleton (simulasi delay saat filter/refresh berubah)
  // --------------------------------------------------------------------
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 380);
    return () => clearTimeout(t);
  }, [filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd, projectName]);

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 500);
  };

  // --------------------------------------------------------------------
  // STATE: search & pagination tabel
  // --------------------------------------------------------------------
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;
  useEffect(() => { setPage(1); setTableSearch(''); }, [filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd]);

  // --------------------------------------------------------------------
  // Bangun trend chart + period rows + (khusus daily) daftar per-orang
  // --------------------------------------------------------------------
  const { trend, periodRows, dailyRoster, periodSubtitle } = useMemo(() => {
    if (filterType === 'daily') {
      // Trend: 14 hari terakhir s/d tanggal terpilih
      const trendPts: TrendPoint[] = [];
      for (let i = 13; i >= 0; i--) {
        const d = addDays(new Date(dailyDate), -i);
        const dateStr = toDateStr(d);
        const dayEntries = pool.filter((e) => e.date === dateStr);
        trendPts.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, mandays: dayEntries.filter((e) => e.status === 'Hadir').length });
      }
      const dayEntries = pool.filter((e) => e.date === dailyDate);
      return {
        trend: trendPts,
        periodRows: [] as PeriodRow[],
        dailyRoster: dayEntries,
        periodSubtitle: `Tren 14 hari terakhir s/d ${dailyDate}`,
      };
    }

    if (filterType === 'weekly') {
      const anchorMonday = isoWeekToMonday(weeklyWeek);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let w = 7; w >= 0; w--) {
        const monday = addDays(anchorMonday, -w * 7);
        const sunday = addDays(monday, 6);
        const rangeStart = toDateStr(monday);
        const rangeEnd = toDateStr(sunday);
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, 7);
        const label = `${monday.getDate()}/${monday.getMonth() + 1}`;
        trendPts.push({ label, mandays: stats.totalMandays });
        rows.push({
          id: `week-${rangeStart}`,
          period: `${monday.getDate()} - ${sunday.getDate()} ${MONTH_NAMES_SHORT[sunday.getMonth()]} ${sunday.getFullYear()}`,
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 8 minggu terakhir s/d minggu ${weeklyWeek}` };
    }

    if (filterType === 'monthly') {
      const [yStr, mStr] = monthlyMonth.split('-');
      const anchor = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let m = 5; m >= 0; m--) {
        const monthDate = addMonths(anchor, -m);
        const y = monthDate.getFullYear();
        const mi = monthDate.getMonth();
        const total = daysInMonth(y, mi);
        const rangeStart = `${y}-${pad2(mi + 1)}-01`;
        const rangeEnd = `${y}-${pad2(mi + 1)}-${pad2(total)}`;
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, total);
        trendPts.push({ label: `${MONTH_NAMES_SHORT[mi]} ${String(y).slice(2)}`, mandays: stats.totalMandays });
        rows.push({
          id: `month-${rangeStart}`,
          period: `${MONTH_NAMES_LONG[mi]} ${y}`,
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 6 bulan terakhir s/d ${MONTH_NAMES_LONG[anchor.getMonth()]} ${anchor.getFullYear()}` };
    }

    if (filterType === 'yearly') {
      const anchorYear = parseInt(yearlyYear, 10);
      const trendPts: TrendPoint[] = [];
      const rows: PeriodRow[] = [];
      for (let y = 4; y >= 0; y--) {
        const year = anchorYear - y;
        const rangeStart = `${year}-01-01`;
        const rangeEnd = `${year}-12-31`;
        const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        const entries = entriesInRange(pool, rangeStart, rangeEnd);
        const stats = summarize(entries, headcount, isLeap ? 366 : 365);
        trendPts.push({ label: String(year), mandays: stats.totalMandays });
        rows.push({
          id: `year-${year}`,
          period: String(year),
          headcount,
          totalMandays: stats.totalMandays,
          attendance: stats.attendance,
          utilisasi: stats.utilisasi,
          rangeStart,
          rangeEnd,
        });
      }
      return { trend: trendPts, periodRows: rows.reverse(), dailyRoster: [], periodSubtitle: `Tren 5 tahun terakhir s/d ${yearlyYear}` };
    }

    // custom range
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    const trendPts: TrendPoint[] = [];
    const rows: PeriodRow[] = [];
    let cursor = new Date(start);
    const endDate = new Date(end);
    let guard = 0;
    while (cursor <= endDate && guard < 366) {
      const dateStr = toDateStr(cursor);
      const entries = pool.filter((e) => e.date === dateStr);
      const stats = summarize(entries, headcount, 1);
      trendPts.push({ label: dateStr.slice(5), mandays: stats.totalMandays });
      rows.push({
        id: `custom-${dateStr}`,
        period: dateStr,
        headcount,
        totalMandays: stats.totalMandays,
        attendance: stats.attendance,
        utilisasi: stats.utilisasi,
        rangeStart: dateStr,
        rangeEnd: dateStr,
      });
      cursor = addDays(cursor, 1);
      guard++;
    }
    return { trend: trendPts, periodRows: rows, dailyRoster: [], periodSubtitle: `${start} s/d ${end}` };
  }, [pool, headcount, filterType, dailyDate, weeklyWeek, monthlyMonth, yearlyYear, customStart, customEnd]);

  // --------------------------------------------------------------------
  // Summary cards: agregat dari seluruh rentang yang lagi ditampilkan (ikut filter)
  // --------------------------------------------------------------------
  const summaryEntries = useMemo(() => {
    if (filterType === 'daily') return pool.filter((e) => e.date === dailyDate);
    if (periodRows.length === 0) return [];
    const start = periodRows[0].rangeStart;
    const end = periodRows[periodRows.length - 1].rangeEnd;
    return entriesInRange(pool, start, end);
  }, [pool, filterType, dailyDate, periodRows]);

  const summaryDays = filterType === 'daily'
    ? 1
    : (() => {
        if (periodRows.length === 0) return 1;
        const start = new Date(periodRows[0].rangeStart);
        const end = new Date(periodRows[periodRows.length - 1].rangeEnd);
        return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
      })();

  const summaryStats = summarize(summaryEntries, headcount, summaryDays);

  // --------------------------------------------------------------------
  // Distribusi status kehadiran (pie chart) - dari rentang yang sama dengan summary
  // --------------------------------------------------------------------
  const statusDistribution = useMemo(() => {
    return STATUS_LIST.map((status) => ({
      status,
      count: summaryEntries.filter((e) => e.status === status).length,
    })).filter((s) => s.count > 0);
  }, [summaryEntries]);

  // --------------------------------------------------------------------
  // Search + pagination
  // --------------------------------------------------------------------
  const dailyFiltered = dailyRoster.filter((r) =>
    r.name.toLowerCase().includes(tableSearch.toLowerCase()) || r.role.toLowerCase().includes(tableSearch.toLowerCase())
  );
  const periodFiltered = periodRows.filter((r) => r.period.toLowerCase().includes(tableSearch.toLowerCase()));

  const isDaily = filterType === 'daily';
  const totalRows = isDaily ? dailyFiltered.length : periodFiltered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedDaily = dailyFiltered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pagedPeriod = periodFiltered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const periodColumnLabel = filterType === 'weekly' ? 'Minggu' : filterType === 'monthly' ? 'Bulan' : filterType === 'yearly' ? 'Tahun' : 'Tanggal';

  // --------------------------------------------------------------------
  // Export handlers
  // --------------------------------------------------------------------
  const handleExportExcel = () => {
    if (isDaily) {
      exportRowsToCSV(
        `Mandays_${projectName}_${dailyDate}.csv`,
        ['Nama', 'Jabatan', 'Shift', 'Status', 'Nilai Manday'],
        dailyFiltered.map((r) => [r.name, r.role, r.shift, r.status, r.mandayValue])
      );
    } else {
      exportRowsToCSV(
        `Mandays_${projectName}_${filterType}.csv`,
        [periodColumnLabel, 'Headcount', 'Total Mandays', 'Attendance (%)', 'Utilisasi (%)'],
        periodFiltered.map((r) => [r.period, r.headcount, r.totalMandays, r.attendance, r.utilisasi])
      );
    }
  };

  const handleExportPDF = () => {
    if (isDaily) {
      exportRowsToPDF(
        `Mandays ${projectName} - ${dailyDate}`,
        ['Nama', 'Jabatan', 'Shift', 'Status', 'Manday'],
        dailyFiltered.map((r) => [r.name, r.role, r.shift, r.status, r.mandayValue])
      );
    } else {
      exportRowsToPDF(
        `Mandays ${projectName} - ${filterType}`,
        [periodColumnLabel, 'Headcount', 'Total Mandays', 'Attendance %', 'Utilisasi %'],
        periodFiltered.map((r) => [r.period, r.headcount, r.totalMandays, `${r.attendance}%`, `${r.utilisasi}%`])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= BREADCRUMB + HEADER ================= */}
      <div>
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
          <button onClick={onBack} className="hover:text-slate-700 transition-colors flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" /> Rekap Mandays
          </button>
          <ChevronRight className="w-3 h-3" />
          <span className="text-slate-600">{projectName}</span>
        </div>
        <h1 className="text-lg font-bold text-slate-800">{projectName}</h1>
        <p className="text-xs text-slate-400 mt-0.5 max-w-xl">
          Analisis mandays &amp; utilisasi manpower untuk proyek/site ini - {headcount} manpower terdaftar, diperbarui otomatis mengikuti filter periode di bawah.
        </p>
      </div>

      {/* ================= SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Users className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{headcount} Orang</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><Briefcase className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Mandays</p>
            <h3 className="text-lg font-bold text-slate-900">{summaryStats.totalMandays.toLocaleString()}</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl"><Activity className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Average Attendance</p>
            <h3 className="text-lg font-bold text-slate-900">{summaryStats.attendance}%</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl"><TrendingUp className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Utilisasi Manpower</p>
            <h3 className="text-lg font-bold text-slate-900">{summaryStats.utilisasi}%</h3>
          </div>
        </div>
      </div>

      {/* ================= FILTER PERIODE ================= */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:justify-between">
          <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
            {([
              ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['custom', 'Custom Range'],
            ] as [FilterType, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterType(key)}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                  filterType === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {filterType === 'daily' && (
              <input type="date" value={dailyDate} onChange={(e) => setDailyDate(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'weekly' && (
              <input type="week" value={weeklyWeek} onChange={(e) => setWeeklyWeek(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'monthly' && (
              <input type="month" value={monthlyMonth} onChange={(e) => setMonthlyMonth(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
            )}
            {filterType === 'yearly' && (
              <select value={yearlyYear} onChange={(e) => setYearlyYear(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700 cursor-pointer">
                {Array.from({ length: 6 }, (_, i) => String(TODAY.getFullYear() - 4 + i)).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {filterType === 'custom' && (
              <div className="flex items-center gap-2">
                <input type="date" value={customStart} max={customEnd} onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
                <span className="text-slate-300">&rarr;</span>
                <input type="date" value={customEnd} min={customStart} onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700" />
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* ================= GRAFIK: TREND + DISTRIBUSI ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="mb-4">
            <CardTitle className="mb-0">Trend Mandays</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{periodSubtitle}</span>
          </div>
          {loading ? (
            <div className="h-72 rounded-xl bg-slate-100 animate-pulse" />
          ) : trend.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada data untuk ditampilkan.</div>
          ) : (
            <div className="h-72 animate-in fade-in duration-300">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <RechartsTooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }} formatter={(v) => [`${v} mandays`, 'Total']} />
                  <Line type="monotone" dataKey="mandays" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 2.5, fill: '#2563eb' }} activeDot={{ r: 5 }} animationDuration={500} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4">
            <CardTitle className="mb-0">Distribusi Status Kehadiran</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Periode berjalan</span>
          </div>
          {loading ? (
            <div className="h-56 rounded-xl bg-slate-100 animate-pulse" />
          ) : statusDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada data.</div>
          ) : (
            <div className="animate-in fade-in duration-300">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusDistribution} cx="50%" cy="50%" innerRadius={45} outerRadius={68} paddingAngle={4} dataKey="count" nameKey="status" animationDuration={500}>
                      {statusDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status]} />
                      ))}
                    </Pie>
                    <RechartsTooltip formatter={(v) => [`${v} orang-hari`, 'Jumlah']} contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-3">
                {statusDistribution.map((s) => (
                  <div key={s.status} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] }} />
                      <span className="font-semibold text-slate-700">{s.status}</span>
                    </span>
                    <span className="font-bold text-slate-800">{s.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ================= TABEL DETAIL ================= */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">
              {isDaily ? 'Daftar Manpower Harian' : `Rekap ${periodColumnLabel}an`}
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Menampilkan {totalRows} data</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder={isDaily ? "Cari nama/jabatan..." : "Cari periode..."}
                value={tableSearch}
                onChange={(e) => { setTableSearch(e.target.value); setPage(1); }}
                className="pl-9 pr-4 py-1.5 w-full sm:w-56 bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
              />
            </div>
            <button onClick={handleRefresh} className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 transition-colors" title="Refresh">
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            </button>
            <button onClick={handleExportExcel} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
            <button onClick={handleExportPDF} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm">
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl animate-in fade-in duration-300">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {isDaily ? (
                    <>
                      <th className="py-3 px-4">Nama</th>
                      <th className="py-3 px-4">Jabatan</th>
                      <th className="py-3 px-4 text-center">Shift</th>
                      <th className="py-3 px-4 text-center">Status Kehadiran</th>
                      <th className="py-3 px-4 text-center">Nilai Manday</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4">{periodColumnLabel}</th>
                      <th className="py-3 px-4 text-center">Headcount</th>
                      <th className="py-3 px-4 text-center">Total Mandays</th>
                      <th className="py-3 px-4 text-center">Attendance</th>
                      <th className="py-3 px-4 text-center">Utilisasi</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {isDaily ? (
                  pagedDaily.length === 0 ? (
                    <tr><td colSpan={5} className="py-10 text-center text-slate-400 font-medium">Tidak ada data untuk tanggal/pencarian ini.</td></tr>
                  ) : (
                    pagedDaily.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800">{r.name}</td>
                        <td className="py-3 px-4 text-slate-600">{r.role}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">{r.shift}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold" style={{ backgroundColor: `${STATUS_COLORS[r.status]}1a`, color: STATUS_COLORS[r.status] }}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-blue-600">{r.mandayValue}</td>
                      </tr>
                    ))
                  )
                ) : (
                  pagedPeriod.length === 0 ? (
                    <tr><td colSpan={5} className="py-10 text-center text-slate-400 font-medium">Tidak ada data yang cocok.</td></tr>
                  ) : (
                    pagedPeriod.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800">{r.period}</td>
                        <td className="py-3 px-4 text-center font-bold text-slate-700">{r.headcount}</td>
                        <td className="py-3 px-4 text-center font-bold text-blue-600">{r.totalMandays}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full font-bold",
                            r.attendance >= 90 ? "bg-emerald-100 text-emerald-700" : r.attendance >= 80 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                          )}>
                            {r.attendance}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full font-bold",
                            r.utilisasi >= 90 ? "bg-emerald-100 text-emerald-700" : r.utilisasi >= 80 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"
                          )}>
                            {r.utilisasi}%
                          </span>
                        </td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between mt-4">
          <span className="text-[11px] text-slate-400 font-mono font-medium">Halaman {currentPage} dari {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage <= 1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}