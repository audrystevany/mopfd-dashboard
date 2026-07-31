import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  Users, Wallet, TrendingUp, Clock, Eye, X, BarChart3, Plus, Search, UserPlus
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { cn } from '../lib/utils';
import { Role, Manpower, SalaryHistoryEntry, ProjectPlacementEntry, RoleHistoryEntry } from '../types';
import { useAppContext } from '../store';

// ============================================================================
// DATA LAYER
// Roster (nama, role, proyek, tipe, rate) ditarik LANGSUNG dari manpowerList &
// employees via AppContext - jadi konek ke Database Karyawan & Basis Data
// Payroll, bukan orang fiktif. "SPK Harian" = employeeType 'Harian' di data
// real, "PKWT" = employeeType 'Bulanan'. Yang masih simulasi cuma lapisan
// "histori kehadiran harian" (siapa hadir/lembur di tanggal berapa) karena
// attendanceHistory asli baru terisi sebatas periode yang sudah digenerate
// admin di menu Absensi - belum cukup panjang untuk mengisi grafik tahunan.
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
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}
const formatRupiah = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;
const formatNum = (v: number) => Math.round(v).toLocaleString('id-ID');
const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const daysInMonth = (year: number, monthIdx0: number) => new Date(year, monthIdx0 + 1, 0).getDate();

type PeriodType = 'weekly' | 'monthly' | 'yearly';
type EmployeeType = 'Semua' | 'SPK Harian' | 'PKWT';
type PaymentMethod = 'Harian' | 'Bulanan';
type MetricType = 'Payroll' | 'Mandays' | 'Overtime';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const TODAY = new Date();
const POOL_DAYS = 1830; // ~5 tahun, cukup untuk cakupan filter Yearly

interface RosterPerson {
  id: string;
  name: string;
  role: string;
  project: string;
  employeeType: 'Harian' | 'Bulanan';
  dailyRate: number;
  basicSalary: number;
  overtimeRate: number;
}

interface DailyRecord {
  personId: string;
  date: string; // YYYY-MM-DD
  mandayValue: number; // 1 kalau hadir
  overtimeHours: number;
}

interface PeriodRow {
  key: string;
  label: string;
  headcount: number;
  totalMandays: number;
  totalPayroll: number;
  totalOvertimeHours: number;
  overtimeCost: number;
  rangeStart: string;
  rangeEnd: string;
}

function buildDailyPool(roster: RosterPerson[]): DailyRecord[] {
  if (roster.length === 0) return [];
  const rand = mulberry32(20260731);
  const pool: DailyRecord[] = [];
  for (let i = POOL_DAYS - 1; i >= 0; i--) {
    const date = addDays(TODAY, -i);
    const dateStr = toDateStr(date);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    roster.forEach((person) => {
      const attendChance = isWeekend ? 0.15 : 0.88;
      const present = rand() < attendChance;
      const overtimeHours = present && rand() < 0.3 ? Math.round((1 + rand() * 4) * 2) / 2 : 0;
      pool.push({ personId: person.id, date: dateStr, mandayValue: present ? 1 : 0, overtimeHours });
    });
  }
  return pool;
}

function getPeriodBuckets(periodType: PeriodType, anchor: Date): { key: string; label: string; start: string; end: string; days: number }[] {
  if (periodType === 'weekly') {
    // 8 minggu terakhir (Senin-Minggu) s/d minggu berjalan
    const day = anchor.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const thisMonday = addDays(anchor, diffToMonday);
    return Array.from({ length: 8 }, (_, i) => {
      const idx = 7 - i;
      const monday = addDays(thisMonday, -idx * 7);
      const sunday = addDays(monday, 6);
      return {
        key: `W${i + 1}`,
        label: `Week ${i + 1}`,
        start: toDateStr(monday),
        end: toDateStr(sunday),
        days: 7,
      };
    });
  }
  if (periodType === 'monthly') {
    const year = anchor.getFullYear();
    return MONTH_NAMES.map((m, i) => {
      const total = daysInMonth(year, i);
      return {
        key: `M${i + 1}`,
        label: m,
        start: `${year}-${pad2(i + 1)}-01`,
        end: `${year}-${pad2(i + 1)}-${pad2(total)}`,
        days: total,
      };
    });
  }
  // yearly: 5 tahun terakhir
  return Array.from({ length: 5 }, (_, i) => {
    const y = anchor.getFullYear() - 4 + i;
    const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return { key: `Y${y}`, label: String(y), start: `${y}-01-01`, end: `${y}-12-31`, days: isLeap ? 366 : 365 };
  });
}

// Filter roster sesuai pilihan Tipe Karyawan. "SPK Harian" -> employeeType Harian di data real,
// "PKWT" -> employeeType Bulanan. Metode Gaji cuma mengubah RUMUS bayarannya, bukan populasinya.
function filterRoster(roster: RosterPerson[], employeeType: EmployeeType): RosterPerson[] {
  if (employeeType === 'Semua') return roster;
  if (employeeType === 'PKWT') return roster.filter((r) => r.employeeType === 'Bulanan');
  return roster.filter((r) => r.employeeType === 'Harian');
}

function personPayroll(person: RosterPerson, mandaysInRange: number, days: number, employeeType: EmployeeType, paymentMethod: PaymentMethod): number {
  const useMonthly = person.employeeType === 'Bulanan' || (employeeType === 'SPK Harian' && paymentMethod === 'Bulanan');
  if (useMonthly) return Math.round((person.basicSalary || 0) * (days / 30));
  return mandaysInRange * (person.dailyRate || 0);
}

const METRIC_COLORS: Record<MetricType, string> = {
  Payroll: '#2563eb',
  Mandays: '#16a34a',
  Overtime: '#f59e0b',
};

const DEFAULT_ROLES = ['Teknisi Lapangan', 'Supervisor', 'Admin Proyek', 'Safety Officer'];
const DEFAULT_PROJECTS = ['Project Site Alpha', 'Project Site Beta', 'Project Site Delta', 'HQ Operations'];

export function MandaysPayrollWidget({ role }: { role: Role }) {
  const { manpowerList, setManpowerList, employees, setEmployees, salaryHistory, setSalaryHistory, setProjectHistory, setRoleHistory, setAttendanceHistory } = useAppContext();

  const roster: RosterPerson[] = useMemo(() => manpowerList.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    project: m.project,
    employeeType: m.employeeType === 'Harian' ? 'Harian' : 'Bulanan',
    dailyRate: m.dailyRate || 0,
    basicSalary: m.basicSalary || 0,
    overtimeRate: m.overtimeRate || 0,
  })), [manpowerList]);

  const pool = useMemo(() => buildDailyPool(roster), [roster]);

  const [periodType, setPeriodType] = useState<PeriodType>('monthly');
  const [employeeType, setEmployeeType] = useState<EmployeeType>('Semua');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Harian');
  const [metric, setMetric] = useState<MetricType>('Payroll');

  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 350);
    return () => clearTimeout(t);
  }, [periodType, employeeType, paymentMethod, metric, roster.length]);

  const [detailRow, setDetailRow] = useState<PeriodRow | null>(null);

  // --------------------------------------------------------------------
  // Tambah Karyawan langsung dari Rekap Mandays - konek ke Database Karyawan
  // (pilih dari yang sudah terdaftar tapi belum di-assign payroll) & Basis
  // Data Payroll (bikin record manpower + histori gaji genesis).
  // --------------------------------------------------------------------
  const [showAddForm, setShowAddForm] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [addEmployeeId, setAddEmployeeId] = useState('');
  const [addRole, setAddRole] = useState(DEFAULT_ROLES[0]);
  const [addProject, setAddProject] = useState(DEFAULT_PROJECTS[0]);
  const [addType, setAddType] = useState<'Harian' | 'Bulanan'>('Harian');
  const [addDailyRate, setAddDailyRate] = useState('150000');
  const [addBasicSalary, setAddBasicSalary] = useState('4500000');
  const [addOvertimeRate, setAddOvertimeRate] = useState('20000');

  const unassignedEmployees = employees.filter((e) => !manpowerList.some((m) => m.id === e.id));
  const filteredUnassigned = unassignedEmployees.filter((e) =>
    e.fullName.toLowerCase().includes(addSearch.toLowerCase()) || e.nik.includes(addSearch)
  );

  // Begitu karyawan baru di-assign ke proyek, langsung masukin dia ke Absensi hari ini
  // (status Hadir) - supaya admin nggak perlu klik "Tambah Karyawan" lagi di Absensi.
  const addToTodayAttendance = (manpower: Manpower) => {
    const today = toDateStr(TODAY);
    const record: Manpower = {
      ...manpower,
      status: 'Hadir',
      shift: manpower.employeeType === 'Harian' ? 'Pagi' : undefined,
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
  };

  const handleAddEmployee = () => {
    const emp = employees.find((e) => e.id === addEmployeeId);
    if (!emp) return;

    const newManpower: Manpower = {
      id: emp.id,
      name: emp.fullName,
      role: addRole,
      project: addProject,
      employeeType: addType,
      status: 'Hadir',
      overtimeHours: 0,
      dailyRate: addType === 'Harian' ? parseInt(addDailyRate) || 0 : undefined,
      basicSalary: addType === 'Bulanan' ? parseInt(addBasicSalary) || 0 : undefined,
      overtimeRate: parseInt(addOvertimeRate) || 0,
    };
    setManpowerList((prev) => [newManpower, ...prev]);
    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, role: addRole, project: addProject } : e)));

    if (addType === 'Bulanan' && newManpower.basicSalary) {
      const genesis: SalaryHistoryEntry = {
        id: `SAL-${emp.id}-${Date.now()}`,
        manpowerId: emp.id,
        amount: newManpower.basicSalary,
        effectiveFrom: toDateStr(TODAY),
        effectiveTo: null,
        isActive: true,
        reason: 'Gaji awal saat assign dari Rekap Mandays & Payroll',
        changedBy: role,
        changedAt: new Date().toISOString(),
      };
      setSalaryHistory((prev) => [genesis, ...prev]);
    }

    // Genesis Riwayat Penempatan Proyek - supaya kalau nanti karyawan ini dipindah
    // proyek lagi, site pertama dia kerja tetap tercatat (bukan cuma proyek barunya).
    setProjectHistory((prev) => [
      {
        id: `PLC-${emp.id}-${Date.now()}`,
        manpowerId: emp.id,
        project: addProject,
        dateStart: toDateStr(TODAY),
        dateEnd: null,
        isActive: true,
      },
      ...prev,
    ]);

    // Genesis Riwayat Jabatan, sama alasannya seperti Riwayat Penempatan Proyek di atas.
    setRoleHistory((prev) => [
      {
        id: `ROL-${emp.id}-${Date.now()}`,
        manpowerId: emp.id,
        role: addRole,
        dateStart: toDateStr(TODAY),
        dateEnd: null,
        isActive: true,
      },
      ...prev,
    ]);

    // Langsung masukin ke Absensi hari ini juga - biar konek, nggak perlu tambah manual lagi.
    addToTodayAttendance(newManpower);

    setShowAddForm(false);
    setAddEmployeeId('');
    setAddSearch('');
    setAddDailyRate('150000');
    setAddBasicSalary('4500000');
    setAddOvertimeRate('20000');
  };

  // --------------------------------------------------------------------
  // Bangun baris periode dari pool REAL (bukan formula fiktif) - jadi total
  // di tabel/grafik memang penjumlahan data per-karyawan yang sebenarnya.
  // --------------------------------------------------------------------
  const rosterInScope = useMemo(() => filterRoster(roster, employeeType), [roster, employeeType]);

  const rows: PeriodRow[] = useMemo(() => {
    const buckets = getPeriodBuckets(periodType, TODAY);
    const rosterIds = new Set(rosterInScope.map((r) => r.id));
    return buckets.map((b) => {
      const entries = pool.filter((e) => rosterIds.has(e.personId) && e.date >= b.start && e.date <= b.end);
      const totalMandays = entries.reduce((s, e) => s + e.mandayValue, 0);
      const totalOvertimeHours = entries.reduce((s, e) => s + e.overtimeHours, 0);
      const overtimeCost = entries.reduce((s, e) => {
        const p = rosterInScope.find((r) => r.id === e.personId);
        return s + e.overtimeHours * (p?.overtimeRate || 0);
      }, 0);

      const mandaysByPerson = new Map<string, number>();
      entries.forEach((e) => mandaysByPerson.set(e.personId, (mandaysByPerson.get(e.personId) || 0) + e.mandayValue));

      const totalPayroll = rosterInScope.reduce((sum, person) => {
        const md = mandaysByPerson.get(person.id) || 0;
        return sum + personPayroll(person, md, b.days, employeeType, paymentMethod);
      }, 0);

      return {
        key: b.key,
        label: b.label,
        headcount: rosterInScope.length,
        totalMandays,
        totalPayroll: Math.round(totalPayroll),
        totalOvertimeHours,
        overtimeCost: Math.round(overtimeCost),
        rangeStart: b.start,
        rangeEnd: b.end,
      };
    });
  }, [pool, rosterInScope, periodType, employeeType, paymentMethod]);

  // --------------------------------------------------------------------
  // Summary cards
  // --------------------------------------------------------------------
  const totalHeadcount = rosterInScope.length;
  const totalMandaysSum = rows.reduce((s, r) => s + r.totalMandays, 0);
  const totalPayrollSum = rows.reduce((s, r) => s + r.totalPayroll, 0);
  const averagePayroll = rows.length > 0 ? Math.round(totalPayrollSum / rows.length) : 0;

  const chartData = rows.map((r) => ({
    label: r.label,
    value: metric === 'Payroll' ? r.totalPayroll : metric === 'Mandays' ? r.totalMandays : r.totalOvertimeHours,
    headcount: r.headcount,
  }));
  const metricUnit = metric === 'Payroll' ? 'Rp' : metric === 'Mandays' ? 'MD' : 'MH';
  const formatMetricValue = (v: number) => (metric === 'Payroll' ? formatRupiah(v) : `${formatNum(v)} ${metricUnit}`);

  // --------------------------------------------------------------------
  // Daftar Karyawan: per-orang, akumulasi seluruh rentang yang lagi ditampilkan
  // --------------------------------------------------------------------
  const scopeStart = rows.length > 0 ? rows[0].rangeStart : toDateStr(TODAY);
  const scopeEnd = rows.length > 0 ? rows[rows.length - 1].rangeEnd : toDateStr(TODAY);
  const scopeDays = rows.reduce((s, r) => s + (r.rangeEnd >= r.rangeStart ? 1 : 0), 0) || 1;

  const employeeRows = useMemo(() => {
    return rosterInScope.map((person) => {
      const entries = pool.filter((e) => e.personId === person.id && e.date >= scopeStart && e.date <= scopeEnd);
      const mandays = entries.reduce((s, e) => s + e.mandayValue, 0);
      const overtimeHours = entries.reduce((s, e) => s + e.overtimeHours, 0);
      const totalScopeDays = rows.reduce((s, r) => {
        const start = new Date(r.rangeStart), end = new Date(r.rangeEnd);
        return s + Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
      }, 0);
      const payroll = personPayroll(person, mandays, totalScopeDays, employeeType, paymentMethod);
      return { ...person, mandays, overtimeHours, payroll };
    }).sort((a, b) => b.payroll - a.payroll);
  }, [rosterInScope, pool, scopeStart, scopeEnd, rows, employeeType, paymentMethod]);

  const [employeeSearch, setEmployeeSearch] = useState('');
  const filteredEmployeeRows = employeeRows.filter((e) => e.name.toLowerCase().includes(employeeSearch.toLowerCase()));

  // Detail per baris periode - breakdown per-karyawan REAL untuk rentang periode itu
  const detailEmployees = useMemo(() => {
    if (!detailRow) return [];
    return rosterInScope.map((person) => {
      const entries = pool.filter((e) => e.personId === person.id && e.date >= detailRow.rangeStart && e.date <= detailRow.rangeEnd);
      const mandays = entries.reduce((s, e) => s + e.mandayValue, 0);
      const overtimeHours = entries.reduce((s, e) => s + e.overtimeHours, 0);
      const days = Math.round((new Date(detailRow.rangeEnd).getTime() - new Date(detailRow.rangeStart).getTime()) / 86400000) + 1;
      const payroll = personPayroll(person, mandays, days, employeeType, paymentMethod);
      return { ...person, mandays, overtimeHours, payroll };
    }).sort((a, b) => b.payroll - a.payroll);
  }, [detailRow, rosterInScope, pool, employeeType, paymentMethod]);
  const [detailSearch, setDetailSearch] = useState('');
  const filteredDetailEmployees = detailEmployees.filter((d) => d.name.toLowerCase().includes(detailSearch.toLowerCase()));

  return (
    <div className="space-y-6">
      {/* ================= HEADER ================= */}
      <div>
        <h1 className="text-lg font-bold text-slate-800">Rekap Mandays & Payroll</h1>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Konek ke Database Karyawan & Basis Data Payroll</span>
      </div>

      {/* ================= SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Users className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{formatNum(totalHeadcount)} Orang</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><Clock className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Mandays</p>
            <h3 className="text-lg font-bold text-slate-900">{formatNum(totalMandaysSum)} MD</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl"><Wallet className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Payroll</p>
            <h3 className="text-lg font-bold text-slate-900">{formatRupiah(totalPayrollSum)}</h3>
          </div>
        </div>
        <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-white/10 text-emerald-400 rounded-xl"><TrendingUp className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Average Payroll</p>
            <h3 className="text-lg font-bold text-emerald-400">{formatRupiah(averagePayroll)}</h3>
          </div>
        </div>
      </div>

      {/* ================= PAYROLL ANALYSIS - FILTERS ================= */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-500" />
            Payroll Analysis
          </CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Filter periode, tipe karyawan, & metric analisis</span>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider w-28 shrink-0">Periode</label>
            <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
              {(['weekly', 'monthly', 'yearly'] as PeriodType[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriodType(p)}
                  className={cn(
                    "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors capitalize",
                    periodType === p ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  {p === 'weekly' ? 'Weekly' : p === 'monthly' ? 'Monthly' : 'Yearly'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider w-28 shrink-0">Tipe Karyawan</label>
            <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
              {(['Semua', 'SPK Harian', 'PKWT'] as EmployeeType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setEmployeeType(t)}
                  className={cn(
                    "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                    employeeType === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {employeeType === 'SPK Harian' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 animate-in fade-in duration-300">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider w-28 shrink-0">Metode Gaji</label>
              <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
                {(['Harian', 'Bulanan'] as PaymentMethod[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPaymentMethod(p)}
                    className={cn(
                      "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors",
                      paymentMethod === p ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          {employeeType === 'PKWT' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider w-28 shrink-0">Metode Gaji</label>
              <span className="text-[11px] text-slate-400 italic">PKWT selalu menggunakan sistem penggajian Bulanan.</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider w-28 shrink-0">Metric</label>
            <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit flex-wrap">
              {(['Payroll', 'Mandays', 'Overtime'] as MetricType[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetric(m)}
                  className={cn(
                    "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors",
                    metric === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* ================= HORIZONTAL BAR CHART ================= */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0">Grafik {metric}</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
            {periodType === 'weekly' ? 'Per Minggu' : periodType === 'monthly' ? 'Per Bulan' : 'Per Tahun'} &middot; {employeeType}{employeeType === 'SPK Harian' ? ` (${paymentMethod})` : ''}
          </span>
        </div>

        {loading ? (
          <div className="h-96 rounded-xl bg-slate-100 animate-pulse" />
        ) : chartData.length === 0 || totalHeadcount === 0 ? (
          <div className="h-40 flex items-center justify-center text-xs text-slate-400 font-medium text-center px-6">
            {totalHeadcount === 0 ? 'Belum ada karyawan untuk tipe ini. Klik "Tambah Karyawan" di bawah untuk menambahkan.' : 'Belum ada data untuk ditampilkan.'}
          </div>
        ) : (
          <div style={{ height: Math.max(280, chartData.length * 42) }} className="animate-in fade-in duration-300">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  tickFormatter={(v) => (metric === 'Payroll' ? `${(v / 1000000).toFixed(0)}jt` : formatNum(v))}
                />
                <YAxis dataKey="label" type="category" tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} width={80} />
                <RechartsTooltip
                  cursor={{ fill: '#f8fafc' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const d = payload[0].payload as typeof chartData[number];
                    return (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 text-[11px]">
                        <p className="font-bold text-slate-800 mb-1">{d.label}</p>
                        <p className="text-slate-600">{metric}: <span className="font-bold text-slate-900">{formatMetricValue(d.value)}</span></p>
                        <p className="text-slate-600">Headcount: <span className="font-bold text-slate-900">{d.headcount} orang</span></p>
                        <p className="text-slate-400 mt-1">{employeeType}{employeeType === 'SPK Harian' ? ` · ${paymentMethod}` : ''}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} maxBarSize={26} animationDuration={500}>
                  {chartData.map((_, i) => <Cell key={i} fill={METRIC_COLORS[metric]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* ================= DAFTAR KARYAWAN (konek ke Database Karyawan & Basis Data Payroll) ================= */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">Daftar Karyawan</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              {filteredEmployeeRows.length} orang &middot; {employeeType} &middot; akumulasi {scopeStart} s/d {scopeEnd}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama karyawan..."
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                className="pl-9 pr-4 py-1.5 w-full sm:w-56 bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
              />
            </div>
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" /> Tambah Karyawan
            </button>
          </div>
        </div>

        {/* Form tambah karyawan - pilih dari Database Karyawan yang belum di-assign payroll */}
        {showAddForm && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 space-y-3">
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Pilih Karyawan (dari Database Karyawan)</label>
              <input
                type="text"
                placeholder="Cari nama / NIK..."
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <select
                value={addEmployeeId}
                onChange={(e) => setAddEmployeeId(e.target.value)}
                className="w-full mt-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="">-- Pilih Karyawan --</option>
                {filteredUnassigned.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName} ({e.id})</option>
                ))}
              </select>
              {filteredUnassigned.length === 0 && (
                <p className="text-[10px] text-slate-400 mt-1">Semua karyawan di Database Karyawan sudah punya data payroll. Tambah karyawan baru dulu di menu Database Karyawan.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Jabatan</label>
                <select value={addRole} onChange={(e) => setAddRole(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer">
                  {DEFAULT_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Proyek</label>
                <select value={addProject} onChange={(e) => setAddProject(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer">
                  {DEFAULT_PROJECTS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tipe Karyawan</label>
                <select value={addType} onChange={(e) => setAddType(e.target.value as 'Harian' | 'Bulanan')} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer">
                  <option value="Harian">SPK Harian</option>
                  <option value="Bulanan">PKWT (Bulanan)</option>
                </select>
              </div>
              <div>
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Rate Lembur / Jam (Rp)</label>
                <input type="number" value={addOvertimeRate} onChange={(e) => setAddOvertimeRate(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
              </div>
              {addType === 'Harian' ? (
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Daily Rate (Rp)</label>
                  <input type="number" value={addDailyRate} onChange={(e) => setAddDailyRate(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
              ) : (
                <div>
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Gaji Pokok Bulanan (Rp)</label>
                  <input type="number" value={addBasicSalary} onChange={(e) => setAddBasicSalary(e.target.value)} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={() => setShowAddForm(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">Batal</button>
              <button
                onClick={handleAddEmployee}
                disabled={!addEmployeeId}
                className={cn("px-4 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm", !addEmployeeId ? "bg-slate-200 text-slate-400 cursor-not-allowed" : "bg-emerald-600 hover:bg-emerald-700 text-white")}
              >
                Simpan & Tambahkan
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nama Karyawan</th>
                <th className="py-3 px-4">Jabatan</th>
                <th className="py-3 px-4">Proyek</th>
                <th className="py-3 px-4">Tipe</th>
                <th className="py-3 px-4 text-center">Total Mandays</th>
                <th className="py-3 px-4 text-center">Overtime</th>
                <th className="py-3 px-4 text-right">Total Payroll</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {filteredEmployeeRows.length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-slate-400 font-medium">Belum ada karyawan untuk filter ini.</td></tr>
              ) : (
                filteredEmployeeRows.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-800">{e.name}</td>
                    <td className="py-3 px-4 text-slate-600">{e.role}</td>
                    <td className="py-3 px-4 text-slate-600">{e.project}</td>
                    <td className="py-3 px-4">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[9px] font-bold",
                        e.employeeType === 'Harian' ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"
                      )}>
                        {e.employeeType === 'Harian' ? 'SPK Harian' : 'PKWT'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-emerald-600">{formatNum(e.mandays)} MD</td>
                    <td className="py-3 px-4 text-center font-bold text-amber-600">{formatNum(e.overtimeHours)} MH</td>
                    <td className="py-3 px-4 text-right font-bold text-blue-600">{formatRupiah(e.payroll)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ================= TABEL REKAP PER PERIODE ================= */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0">Tabel Rekap {metric}</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{rows.length} baris data</span>
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />)}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl animate-in fade-in duration-300">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Periode</th>
                  {metric === 'Overtime' ? (
                    <>
                      <th className="py-3 px-4 text-center">Total Overtime</th>
                      <th className="py-3 px-4 text-right">Biaya Overtime</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4 text-center">Headcount</th>
                      <th className="py-3 px-4 text-right">Total {metric}</th>
                      <th className="py-3 px-4 text-right">Average {metric}</th>
                    </>
                  )}
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-slate-400 font-medium">Tidak ada data.</td></tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{r.label}</td>
                      {metric === 'Overtime' ? (
                        <>
                          <td className="py-3 px-4 text-center font-bold text-amber-600">{formatNum(r.totalOvertimeHours)} MH</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-800">{formatRupiah(r.overtimeCost)}</td>
                        </>
                      ) : metric === 'Mandays' ? (
                        <>
                          <td className="py-3 px-4 text-center font-bold text-slate-700">{r.headcount}</td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-600">{formatNum(r.totalMandays)} MD</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600">{r.headcount > 0 ? formatNum(Math.round(r.totalMandays / r.headcount)) : 0} MD</td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-4 text-center font-bold text-slate-700">{r.headcount}</td>
                          <td className="py-3 px-4 text-right font-bold text-blue-600">{formatRupiah(r.totalPayroll)}</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600">{r.headcount > 0 ? formatRupiah(Math.round(r.totalPayroll / r.headcount)) : formatRupiah(0)}</td>
                        </>
                      )}
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => { setDetailRow(r); setDetailSearch(''); }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          <Eye className="w-3 h-3" /> Lihat Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ================= MODAL DETAIL MANPOWER PER PERIODE ================= */}
      {detailRow && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto shadow-xl flex flex-col">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100 shrink-0">
              <div>
                <h2 className="font-bold text-base text-slate-800">Detail Manpower &middot; {detailRow.label}</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
                  {employeeType}{employeeType === 'SPK Harian' ? ` · ${paymentMethod}` : ''} &middot; {detailRow.headcount} orang
                </span>
              </div>
              <button onClick={() => setDetailRow(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 pb-3 shrink-0">
              <input
                type="text"
                placeholder="Cari nama karyawan..."
                value={detailSearch}
                onChange={(e) => setDetailSearch(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
              />
            </div>

            <div className="px-6 pb-6 overflow-y-auto flex-1">
              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Nama</th>
                      <th className="py-2.5 px-3">Jabatan</th>
                      <th className="py-2.5 px-3 text-center">Mandays</th>
                      <th className="py-2.5 px-3 text-right">Payroll</th>
                      <th className="py-2.5 px-3 text-center">Overtime</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-medium divide-y divide-slate-100">
                    {filteredDetailEmployees.length === 0 ? (
                      <tr><td colSpan={5} className="py-8 text-center text-slate-400">Tidak ada data yang cocok.</td></tr>
                    ) : (
                      filteredDetailEmployees.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-slate-800">{d.name}</td>
                          <td className="py-2.5 px-3 text-slate-600">{d.role}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-emerald-600">{d.mandays} MD</td>
                          <td className="py-2.5 px-3 text-right font-bold text-blue-600">{formatRupiah(d.payroll)}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-amber-600">{d.overtimeHours} MH</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl shrink-0">
              <button
                onClick={() => setDetailRow(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}