import React, { useMemo, useState } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { 
  Users, CalendarDays, Briefcase, TrendingUp, TrendingDown, Minus, 
  CheckCircle2, AlertCircle, XCircle, FileText, Activity, ShieldCheck,
  Search, Download, Upload, FileSpreadsheet, Plus, Trash2, Filter,
  ArrowLeft, Calendar, UserPlus, Info, Award, AlertTriangle, BarChart3, ChevronDown, ChevronUp
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';
import { generateMonthlyBudgetTrend } from '../lib/budgetChart';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// Daftar tahun buat dropdown: 5 tahun ke belakang sampai 1 tahun ke depan,
// dihitung dari tahun berjalan.
function getYearOptions(): number[] {
  const kini = new Date().getFullYear();
  const out: number[] = [];
  for (let y = kini + 1; y >= kini - 5; y--) out.push(y);
  return out;
}

export function SalaryWidget({ role }: { role: Role }) {
  const { manpowerList, employees, attendanceHistory, salaryHistory, rateHistory, projectBudgets } = useAppContext();

  // Filter periode DIPISAH jadi dua: Bulan & Tahun, biar gampang lompat ke
  // periode manapun tanpa harus scroll daftar gabungan yang panjang.
  const yearOptions = useMemo(() => getYearOptions(), []);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonthNum, setSelectedMonthNum] = useState<number>(new Date().getMonth() + 1); // 1-12

  // Gabungan "YYYY-MM" - dipakai internal buat nyaring data absensi & gaji.
  const selectedMonth = `${selectedYear}-${String(selectedMonthNum).padStart(2, '0')}`;

  if (role === 'Project Manager' || role === 'Manpower / Staff') return null;

  const getEmployee = (id: string) => employees.find((e) => e.id === id);

  // Rate Harian yang berlaku PADA tanggal tertentu - sama persis logikanya
  // kayak di Gaji Harian & Kasbon, biar konsisten (histori nggak ikut berubah
  // kalau rate master diedit belakangan).
  const getRateForDate = (employeeId: string, date: string) => {
    const entry = rateHistory.find(
      (r) => r.manpowerId === employeeId && r.effectiveFrom <= date && (r.effectiveTo === null || r.effectiveTo >= date)
    );
    if (entry) return entry;
    const emp = getEmployee(employeeId);
    return { dailyRate: emp?.dailyRate || 0, standbyRate: emp?.standbyRate || 0, overtimeRate: emp?.overtimeRate || 0, allowance: emp?.allowance || 0 };
  };

  // Gaji Bulanan yang berlaku PADA bulan tertentu - ambil dari Riwayat Gaji
  // (bukan cuma basicSalary master live), biar sesuai kondisi bulan itu.
  // Sekarang juga mencakup Standby/Overtime/Allowance per periode, bukan
  // cuma gaji pokok - biar rekap bulan lama nggak ikut berubah kalau
  // rate-rate itu diedit belakangan.
  const getBulananRateForMonth = (employeeId: string, monthStr: string) => {
    const monthEnd = `${monthStr}-31`; // string compare aman karena format YYYY-MM-DD konsisten
    const entry = salaryHistory
      .filter((s) => s.manpowerId === employeeId && s.effectiveFrom <= monthEnd && (!s.effectiveTo || s.effectiveTo >= `${monthStr}-01`))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    const emp = getEmployee(employeeId);
    if (entry) {
      // Baris Riwayat Gaji LAMA (dibuat sebelum standbyRate/overtimeRate/
      // allowance ada di tabel ini) nyimpen ketiganya sebagai 0 default -
      // padahal master Employee udah keisi. Kalau ketiganya kebetulan 0
      // BARENGAN, anggap baris lama yang belum kesentuh, pakai punya master
      // buat 3 field itu (amount/gaji pokok tetap dari histori).
      const legacyUnset = entry.standbyRate === 0 && entry.overtimeRate === 0 && entry.allowance === 0;
      return {
        amount: entry.amount,
        standbyRate: legacyUnset ? (emp?.standbyRate || 0) : (entry.standbyRate || 0),
        overtimeRate: legacyUnset ? (emp?.overtimeRate || 0) : (entry.overtimeRate || 0),
        allowance: legacyUnset ? (emp?.allowance || 0) : (entry.allowance || 0),
      };
    }
    return { amount: emp?.basicSalary || 0, standbyRate: emp?.standbyRate || 0, overtimeRate: emp?.overtimeRate || 0, allowance: emp?.allowance || 0 };
  };

  // ------------------------------------------------------------------
  // REKAP PER BULAN (dipilih dari dropdown) - Gaji Pokok Bulanan + Harian
  // (sesuai kehadiran real, semua site/proyek) + Realisasi Overtime.
  // ------------------------------------------------------------------
  const monthlyRecap = useMemo(() => {
    let gajiPokokBulanan = 0;
    let gajiPokokHarian = 0;
    let realisasiOvertime = 0;
    let totalAllowance = 0;
    let totalKehadiranHarian = 0;

    // Bulanan: gaji pokok dari Riwayat Gaji yang berlaku bulan itu, dihitung
    // sekali per orang (flat per bulan). Allowance-nya SENDIRI dihitung di
    // bawah per hari absensi (sama kayak Harian) - bukan flat lagi.
    const bulananIds = new Set(manpowerList.filter((m) => m.employeeType === 'Bulanan').map((m) => m.id));
    bulananIds.forEach((id) => {
      gajiPokokBulanan += getBulananRateForMonth(id, selectedMonth).amount;
    });

    // Harian & Overtime & Allowance (semua tipe): scan tiap hari absensi
    // dalam bulan yang dipilih, di SEMUA proyek/site. Allowance Bulanan
    // maupun Harian SAMA-SAMA cuma dihitung di hari yang ditandai
    // "diberikan" di absensi - bukan flat per bulan.
    attendanceHistory
      .filter((day) => day.date.startsWith(selectedMonth))
      .forEach((day) => {
        day.records.forEach((rec) => {
          const emp = getEmployee(rec.id);
          if (!emp) return;
          if (emp.employeeType === 'Harian') {
            const rate = getRateForDate(rec.id, day.date);
            if (rec.status === 'Hadir') {
              const pct = rec.shift === 'Pagi & Siang' ? 1 : (rec.shift === 'Pagi' || rec.shift === 'Siang') ? 0.5 : 0;
              gajiPokokHarian += (rate.dailyRate || 0) * pct;
              totalKehadiranHarian += 1;
            }
            if ((rec.status === 'Hadir' || rec.status === 'Standby') && (rec.overtimeHours || 0) > 0) {
              // Rate Overtime Harian = per 0.5 jam
              realisasiOvertime += (rec.overtimeHours / 0.5) * (rate.overtimeRate || 0);
            }
            if (rec.allowanceGiven) {
              totalAllowance += rate.allowance || 0;
            }
          } else {
            // Bulanan: overtime pakai rate flat (jam x rate), bukan per 0.5 jam.
            // Rate diambil dari Riwayat Gaji bulan itu (bukan master live).
            const salRate = getBulananRateForMonth(rec.id, selectedMonth);
            if ((rec.overtimeHours || 0) > 0) {
              realisasiOvertime += rec.overtimeHours * salRate.overtimeRate;
            }
            if (rec.allowanceGiven) {
              totalAllowance += salRate.allowance || 0;
            }
          }
        });
      });

    const totalGajiPokok = gajiPokokBulanan + gajiPokokHarian;
    const totalAlokasiPayroll = totalGajiPokok + realisasiOvertime + totalAllowance;

    return { gajiPokokBulanan, gajiPokokHarian, totalGajiPokok, realisasiOvertime, totalAllowance, totalAlokasiPayroll, totalKehadiranHarian, bulananCount: bulananIds.size };
  }, [selectedMonth, manpowerList, employees, attendanceHistory, salaryHistory, rateHistory]);

  const totalEmployees = manpowerList.length;

  // Total budget seluruh proyek - SUMBER YANG SAMA dipakai di Finance Project,
  // jadi grafik di sini otomatis konsisten dengan grafik di Finance Project.
  const DEFAULT_BUDGET = 120000000;
  const projects = Array.from(new Set(manpowerList.map((m) => m.project))).filter(Boolean);
  const totalBudgetAllProjects = projects.reduce((sum, p) => sum + (projectBudgets[p] ?? DEFAULT_BUDGET), 0);
  const monthlyTrend = generateMonthlyBudgetTrend(totalBudgetAllProjects, monthlyRecap.totalAlokasiPayroll, 20260731);

  return (
    <div className="space-y-6">
      {/* Pilih Bulan - semua kartu & grafik di bawah ngikutin bulan yang dipilih */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Rekap Payroll Bulanan</h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedMonthNum}
            onChange={(e) => setSelectedMonthNum(parseInt(e.target.value, 10))}
            className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer shadow-sm"
            title="Pilih bulan"
          >
            {MONTH_NAMES.map((nama, i) => (
              <option key={nama} value={i + 1}>{nama}</option>
            ))}
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer shadow-sm"
            title="Pilih tahun"
          >
            {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* Dynamic Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Manpower</span>
          <span className="text-lg font-bold text-slate-800 block mt-1">{totalEmployees} Karyawan</span>
          <span className="text-[9px] text-slate-500 block mt-1">{monthlyRecap.bulananCount} Bulanan &middot; {totalEmployees - monthlyRecap.bulananCount} Harian</span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Gaji Pokok</span>
          <span className="text-lg font-mono font-bold text-slate-800 block mt-1">Rp {monthlyRecap.totalGajiPokok.toLocaleString('id-ID')}</span>
          <span className="text-[9px] text-slate-500 block mt-1">Bulanan Rp {monthlyRecap.gajiPokokBulanan.toLocaleString('id-ID')} + Harian Rp {monthlyRecap.gajiPokokHarian.toLocaleString('id-ID')}</span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Realisasi Overtime (Lembur)</span>
          <span className="text-lg font-mono font-bold text-blue-600 block mt-1">Rp {monthlyRecap.realisasiOvertime.toLocaleString('id-ID')}</span>
          <span className="text-[9px] text-slate-500 block mt-1">Rekap dari absensi bulan ini</span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Allowance</span>
          <span className="text-lg font-mono font-bold text-amber-600 block mt-1">Rp {monthlyRecap.totalAllowance.toLocaleString('id-ID')}</span>
          <span className="text-[9px] text-slate-500 block mt-1">Bulanan flat/bulan + Harian yang ditandai "diberikan"</span>
        </div>
        <div className="bg-blue-50/40 border border-blue-100 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-blue-500 font-bold uppercase tracking-wider block">Total Alokasi Payroll</span>
          <span className="text-lg font-mono font-bold text-blue-700 block mt-1">Rp {monthlyRecap.totalAlokasiPayroll.toLocaleString('id-ID')}</span>
          <span className="text-[9px] text-blue-600 font-medium block mt-1">Gaji Pokok + Overtime + Allowance, bulan terpilih</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Chart View */}
        <div className="bg-white rounded-xl border border-slate-200/60 p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Perbandingan Budget vs Realisasi</h4>
                <p className="text-[10px] text-slate-400">Analisis pengeluaran upah 12 bulan terakhir</p>
              </div>
            </div>
            <div className="h-52.5 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace'}} tickFormatter={(v) => `${(v / 1000000).toFixed(0)}jt`} />
                  <RechartsTooltip 
                    formatter={(value: any) => `Rp ${Number(value).toLocaleString('id-ID')}`}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Line type="monotone" dataKey="Budget" name="HR Budget" stroke="#eab308" strokeWidth={2} dot={{r: 3, fill: '#eab308'}} />
                  <Line type="monotone" dataKey="Realisasi" name="Actual Payroll Cost" stroke="#dc2626" strokeWidth={3} dot={{r: 4, fill: '#dc2626'}} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}