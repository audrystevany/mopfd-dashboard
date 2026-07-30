import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  Users, Wallet, TrendingUp, Clock, Eye, X, BarChart3
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { cn } from '../lib/utils';
import { Role } from '../types';

// ============================================================================
// DUMMY DATA LAYER (deterministik, seeded) - siap diganti ke API tanpa ubah UI.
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

type PeriodType = 'weekly' | 'monthly' | 'yearly';
type EmployeeType = 'Semua' | 'SPK Harian' | 'PKWT';
type PaymentMethod = 'Harian' | 'Bulanan';
type MetricType = 'Payroll' | 'Mandays' | 'Overtime';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const CURRENT_YEAR = 2026;

interface PeriodRow {
  key: string;
  label: string;
  headcount: number;
  totalMandays: number;
  totalPayroll: number;
  totalOvertimeHours: number;
  overtimeCost: number;
}

interface ManpowerDetail {
  id: string;
  name: string;
  department: string;
  mandays: number;
  payroll: number;
  overtimeHours: number;
}

const DEPARTMENTS = ['Produksi', 'Operasional', 'Logistik', 'Teknisi', 'Supervisi'];
const FIRST_NAMES = ['Ahmad', 'Bambang', 'Cahyo', 'Dedi', 'Eko', 'Farhan', 'Gilang', 'Hendra', 'Indra', 'Joko', 'Krisna', 'Lukman', 'Made', 'Nanda', 'Oscar'];
const LAST_NAMES = ['Subarjo', 'Tri', 'Utomo', 'Kurniawan', 'Prasetyo', 'Azis', 'Ramadhan', 'Wijaya', 'Hermawan', 'Susilo'];

function getPeriodLabels(periodType: PeriodType): { key: string; label: string }[] {
  if (periodType === 'weekly') {
    return Array.from({ length: 8 }, (_, i) => ({ key: `W${i + 1}`, label: `Week ${i + 1}` }));
  }
  if (periodType === 'monthly') {
    return MONTH_NAMES.map((m, i) => ({ key: `M${i + 1}`, label: m }));
  }
  return Array.from({ length: 5 }, (_, i) => {
    const y = CURRENT_YEAR - 4 + i;
    return { key: `Y${y}`, label: String(y) };
  });
}

function getBaseHeadcount(employeeType: EmployeeType, paymentMethod: PaymentMethod): number {
  if (employeeType === 'Semua') return 42;
  if (employeeType === 'PKWT') return 17;
  // SPK Harian
  return paymentMethod === 'Harian' ? 16 : 9;
}

function generatePeriodRow(periodKey: string, label: string, periodType: PeriodType, employeeType: EmployeeType, paymentMethod: PaymentMethod): PeriodRow {
  const rand = mulberry32(hashStr(`${periodKey}|${employeeType}|${paymentMethod}|v2`));
  const baseHeadcount = getBaseHeadcount(employeeType, paymentMethod);
  const headcount = Math.max(1, Math.round(baseHeadcount * (0.85 + rand() * 0.3)));

  // Skala kerja per jenis periode (perkiraan hari kerja efektif)
  const workDays = periodType === 'weekly' ? 6 : periodType === 'monthly' ? 24 : 288;
  const attendanceRate = 0.8 + rand() * 0.15;
  const totalMandays = Math.round(headcount * workDays * attendanceRate / (employeeType === 'PKWT' || paymentMethod === 'Bulanan' ? 1.15 : 1));

  const isDailyPaid = employeeType === 'Semua' ? rand() > 0.4 : (employeeType === 'SPK Harian' && paymentMethod === 'Harian');
  const dailyRate = 150000 + Math.round(rand() * 70000);
  const monthlySalary = 4500000 + Math.round(rand() * 2000000);
  const monthsInPeriod = periodType === 'weekly' ? 0.25 : periodType === 'monthly' ? 1 : 12;

  const payrollFromDaily = totalMandays * dailyRate;
  const payrollFromMonthly = headcount * monthlySalary * monthsInPeriod;
  const totalPayroll = employeeType === 'PKWT'
    ? payrollFromMonthly
    : employeeType === 'SPK Harian'
      ? (paymentMethod === 'Harian' ? payrollFromDaily : payrollFromMonthly)
      : Math.round(payrollFromDaily * 0.55 + payrollFromMonthly * 0.45);

  const overtimeHoursPerPerson = (2 + rand() * 6) * (periodType === 'weekly' ? 1 : periodType === 'monthly' ? 4 : 48);
  const totalOvertimeHours = Math.round(headcount * overtimeHoursPerPerson);
  const overtimeRate = 20000 + Math.round(rand() * 15000);
  const overtimeCost = totalOvertimeHours * overtimeRate;

  return { key: periodKey, label, headcount, totalMandays, totalPayroll: Math.round(totalPayroll), totalOvertimeHours, overtimeCost };
}

function generateManpowerDetail(periodKey: string, row: PeriodRow): ManpowerDetail[] {
  const rand = mulberry32(hashStr(`detail|${periodKey}|${row.headcount}`));
  return Array.from({ length: row.headcount }, (_, i) => {
    const mandays = Math.max(1, Math.round((row.totalMandays / row.headcount) * (0.7 + rand() * 0.6)));
    const payroll = Math.max(0, Math.round((row.totalPayroll / row.headcount) * (0.75 + rand() * 0.5)));
    const overtimeHours = Math.max(0, Math.round((row.totalOvertimeHours / row.headcount) * (0.5 + rand() * 1)));
    return {
      id: `MP-${periodKey}-${i + 1}`,
      name: `${FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)]}`,
      department: DEPARTMENTS[Math.floor(rand() * DEPARTMENTS.length)],
      mandays,
      payroll,
      overtimeHours,
    };
  }).sort((a, b) => b.payroll - a.payroll);
}

const METRIC_COLORS: Record<MetricType, string> = {
  Payroll: '#2563eb',
  Mandays: '#16a34a',
  Overtime: '#f59e0b',
};

export function MandaysPayrollWidget({ role }: { role: Role }) {
  const [periodType, setPeriodType] = useState<PeriodType>('monthly');
  const [employeeType, setEmployeeType] = useState<EmployeeType>('Semua');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Harian');
  const [metric, setMetric] = useState<MetricType>('Payroll');

  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 350);
    return () => clearTimeout(t);
  }, [periodType, employeeType, paymentMethod, metric]);

  const [detailRow, setDetailRow] = useState<PeriodRow | null>(null);
  const [detailSearch, setDetailSearch] = useState('');

  const effectivePaymentMethod: PaymentMethod = employeeType === 'SPK Harian' ? paymentMethod : 'Bulanan';

  const rows: PeriodRow[] = useMemo(() => {
    const labels = getPeriodLabels(periodType);
    return labels.map(({ key, label }) => generatePeriodRow(key, label, periodType, employeeType, effectivePaymentMethod));
  }, [periodType, employeeType, effectivePaymentMethod]);

  // --------------------------------------------------------------------
  // Summary cards - agregat seluruh periode yang ditampilkan, ikut filter aktif
  // --------------------------------------------------------------------
  const totalHeadcount = rows.length > 0 ? Math.round(rows.reduce((s, r) => s + r.headcount, 0) / rows.length) : 0;
  const totalMandaysSum = rows.reduce((s, r) => s + r.totalMandays, 0);
  const totalPayrollSum = rows.reduce((s, r) => s + r.totalPayroll, 0);
  const averagePayroll = rows.length > 0 ? Math.round(totalPayrollSum / rows.length) : 0;

  // --------------------------------------------------------------------
  // Chart data sesuai metric aktif
  // --------------------------------------------------------------------
  const chartData = rows.map((r) => ({
    label: r.label,
    value: metric === 'Payroll' ? r.totalPayroll : metric === 'Mandays' ? r.totalMandays : r.totalOvertimeHours,
    headcount: r.headcount,
    raw: r,
  }));

  const metricUnit = metric === 'Payroll' ? 'Rp' : metric === 'Mandays' ? 'MD' : 'MH';
  const formatMetricValue = (v: number) => (metric === 'Payroll' ? formatRupiah(v) : `${formatNum(v)} ${metricUnit}`);

  const detailList = detailRow ? generateManpowerDetail(detailRow.key + periodType + employeeType + effectivePaymentMethod, detailRow) : [];
  const filteredDetailList = detailList.filter((d) => d.name.toLowerCase().includes(detailSearch.toLowerCase()) || d.department.toLowerCase().includes(detailSearch.toLowerCase()));

  return (
    <div className="space-y-6">
      {/* ================= HEADER ================= */}
      <div>
        <h1 className="text-lg font-bold text-slate-800">Rekap Mandays & Payroll</h1>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Analisis Gabungan Mandays, Payroll & Overtime</span>
      </div>

      {/* ================= SUMMARY CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4 transition-all">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Users className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{formatNum(totalHeadcount)} Orang</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4 transition-all">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><Clock className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Mandays</p>
            <h3 className="text-lg font-bold text-slate-900">{formatNum(totalMandaysSum)} MD</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4 transition-all">
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl"><Wallet className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Payroll</p>
            <h3 className="text-lg font-bold text-slate-900">{formatRupiah(totalPayrollSum)}</h3>
          </div>
        </div>
        <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm flex items-center space-x-4 transition-all">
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
          {/* Periode */}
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

          {/* Tipe Karyawan */}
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

          {/* Metode Penggajian - hanya muncul kalau SPK Harian */}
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

          {/* Metric */}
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
        ) : chartData.length === 0 ? (
          <div className="h-96 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada data untuk ditampilkan.</div>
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
                  contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0', padding: '8px 12px' }}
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

      {/* ================= TABEL REKAP ================= */}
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
                placeholder="Cari nama atau departemen..."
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
                      <th className="py-2.5 px-3">Departemen</th>
                      <th className="py-2.5 px-3 text-center">Mandays</th>
                      <th className="py-2.5 px-3 text-right">Payroll</th>
                      <th className="py-2.5 px-3 text-center">Overtime</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-medium divide-y divide-slate-100">
                    {filteredDetailList.length === 0 ? (
                      <tr><td colSpan={5} className="py-8 text-center text-slate-400">Tidak ada data yang cocok.</td></tr>
                    ) : (
                      filteredDetailList.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-slate-800">{d.name}</td>
                          <td className="py-2.5 px-3 text-slate-600">{d.department}</td>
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