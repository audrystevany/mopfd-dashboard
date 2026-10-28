import React, { useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer
} from 'recharts';
import { Wallet, TrendingUp, Receipt, Pencil, Check } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { ProjectInvoiceListWidget } from './Projectinvoicelistwidget';
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { generateMonthlyBudgetTrend } from '../lib/budgetChart';
import { resolveBulananRate, resolveHarianRate } from '../lib/rateResolver';

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ============================================================================
// Finance Project - ringkasan anggaran & realisasi per proyek.
// plus grafik Budget vs Realisasi (line chart bulanan) yang konek ke data yang
// sama persis dipakai di Dashboard Eksekutif (Proyeksi Anggaran & Realisasi
// Payroll) - satu sumber data (projectBudgets di context), bukan dua angka
// yang terpisah.
// ============================================================================

const formatRupiah = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;
const formatRupiahShort = (v: number) => `${(v / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`;

// Target budget per proyek - dummy default, bisa diedit langsung di UI (belum ada
// sumber "budget yang disetujui" resmi di sistem, jadi ini titik awal yang wajar).
const DEFAULT_BUDGET = 120000000;

export function FinanceProjectWidget({ role }: { role: Role }) {
  const { manpowerList, employees, salaryHistory, rateHistory, projectBudgets: budgets, setProjectBudgets: setBudgets } = useAppContext();

  const projects = useMemo(
    () => Array.from(new Set(manpowerList.map((m) => m.project))).filter(Boolean).sort(),
    [manpowerList]
  );

  const getBudget = (p: string) => budgets[p] ?? DEFAULT_BUDGET;

  const [selectedChartProject, setSelectedChartProject] = useState<string>('Semua Proyek');

  const [editingProject, setEditingProject] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const startEdit = (p: string) => {
    setEditingProject(p);
    setEditValue(String(getBudget(p)));
  };
  const saveEdit = (p: string) => {
    const newBudget = parseInt(editValue) || 0;
    setBudgets((prev) => ({ ...prev, [p]: newBudget }));
    setEditingProject(null);
    api.post('/api/project-meta', {
      projectName: p,
      budget: newBudget,
    }).catch((err) => {
      console.error('Gagal simpan Budget ke backend:', err);
      alert(`Gagal menyimpan Budget ke database: ${err.message}\n\nCoba ulangi lagi.`);
    });
  };

  // Data lengkap semua proyek - dipakai buat summary card & tabel (nggak ikut filter dropdown)
  const chartRows = projects.map((p) => {
    const realisasi = manpowerList
      .filter((m) => m.project === p)
      .reduce((sum, m) => {
        // Rate project ini yang berlaku sekarang (Gaji & Posisi project ->
        // Default -> master), bukan rate master m.basicSalary dkk.
        const emp = employees.find((e) => e.id === m.id);
        const today = todayLocal();
        const rate = (emp?.employeeType || m.employeeType) === 'Bulanan'
          ? resolveBulananRate(emp, salaryHistory, m.id, today.slice(0, 7), p)
          : { amount: 0, ...resolveHarianRate(emp, rateHistory, m.id, today, p) };
        const basic = rate.amount || 0;
        const allowance = rate.allowance || 0;
        const ot = (m.overtimeHours || 0) * (rate.overtimeRate || 0);
        return sum + basic + allowance + ot;
      }, 0);
    const budget = getBudget(p);
    return {
      project: p,
      shortLabel: p.replace('Project Site ', '').replace('HQ Operations', 'HQ'),
      Budget: budget,
      Realisasi: realisasi,
      pct: budget > 0 ? Math.round((realisasi / budget) * 100) : 0,
    };
  });

  const totalBudget = chartRows.reduce((s, d) => s + d.Budget, 0);
  const totalRealisasi = chartRows.reduce((s, d) => s + d.Realisasi, 0);

  // Angka yang dipakai grafik bulanan (mode 1 proyek) - ikut proyek yang lagi dipilih di dropdown
  const scopedBudget = selectedChartProject === 'Semua Proyek'
    ? totalBudget
    : (chartRows.find((d) => d.project === selectedChartProject)?.Budget || 0);
  const scopedRealisasi = selectedChartProject === 'Semua Proyek'
    ? totalRealisasi
    : (chartRows.find((d) => d.project === selectedChartProject)?.Realisasi || 0);

  // Seed beda per pilihan/proyek, biar bentuk trennya bervariasi tapi tetap
  // konsisten (nggak berubah-ubah tiap render) buat proyek yang sama.
  const seedFromString = (s: string) => Array.from(s).reduce((acc, c) => acc + c.charCodeAt(0), 0) * 97 + 20260731;
  const monthlyChartData = generateMonthlyBudgetTrend(scopedBudget, scopedRealisasi, seedFromString(selectedChartProject));

  // Palet warna buat bedain mini-chart per proyek di small multiples
  const PROJECT_CHIP_COLORS = ['#2563eb', '#9333ea', '#f97316', '#0d9488', '#65a30d', '#be185d'];

  // Tren bulanan PER PROYEK (buat small multiples di bawah grafik utama) - grafik
  // utama tetap bersih cuma 2 garis, perbandingan antar proyek ditaruh terpisah
  // dalam mini-chart kecil biar nggak numpuk/ramai di satu grafik gede.
  const perProjectTrends = useMemo(() => {
    return chartRows.map((row) => ({
      project: row.project,
      shortLabel: row.shortLabel,
      data: generateMonthlyBudgetTrend(row.Budget, row.Realisasi, seedFromString(row.project)),
    }));
  }, [chartRows]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-slate-800">Finance Project</h1>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Anggaran, Realisasi & Rekap Invoice</span>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Wallet className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Budget (Semua Proyek)</p>
            <h3 className="text-lg font-bold text-slate-900">{formatRupiah(totalBudget)}</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><TrendingUp className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Realisasi</p>
            <h3 className="text-lg font-bold text-slate-900">{formatRupiah(totalRealisasi)}</h3>
          </div>
        </div>
        <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-white/10 text-emerald-400 rounded-xl"><Receipt className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Persentase Serapan</p>
            <h3 className="text-lg font-bold text-emerald-400">{totalBudget > 0 ? Math.round((totalRealisasi / totalBudget) * 100) : 0}%</h3>
          </div>
        </div>
      </div>

      {/* Grafik Budget vs Realisasi - line chart bulanan, konek ke Dashboard Eksekutif */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">Grafik Budget vs Realisasi Proyeksi</CardTitle>
          </div>
          <select
            value={selectedChartProject}
            onChange={(e) => setSelectedChartProject(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer w-fit"
          >
            <option value="Semua Proyek">Semua Proyek</option>
            {projects.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>

        {chartRows.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-xs text-slate-400 font-medium">Belum ada proyek dengan data manpower.</div>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatRupiahShort(v)} />
                <RechartsTooltip
                  formatter={(value: any, name: any) => [formatRupiah(Number(value) || 0), name]}
                  contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e2e8f0' }}
                />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600 }} />
                <Line type="monotone" dataKey="Budget" name="Budget" stroke="#eab308" strokeWidth={2.5} dot={{ r: 3, fill: '#eab308' }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="Realisasi" name="Realisasi" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 3, fill: '#dc2626' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Small multiples per proyek - biar bisa bandingin antar proyek tanpa bikin
            satu grafik gede jadi ramai/numpuk. Cuma muncul pas mode "Semua Proyek". */}
        {selectedChartProject === 'Semua Proyek' && perProjectTrends.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100">
            {perProjectTrends.map((pt, i) => (
              <button
                key={pt.project}
                onClick={() => setSelectedChartProject(pt.project)}
                className="text-left bg-slate-50 hover:bg-slate-100 border border-slate-100 rounded-xl p-3 transition-colors"
              >
                <span className="text-[10px] font-bold text-slate-700 block mb-1 truncate" title={pt.project}>{pt.project}</span>
                <div className="h-16">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={pt.data} margin={{ top: 2, right: 2, left: 2, bottom: 0 }}>
                      <Line type="monotone" dataKey="Budget" stroke="#eab308" strokeWidth={1.5} dot={false} />
                      <Line type="monotone" dataKey="Realisasi" stroke="#dc2626" strokeWidth={1.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Keterangan per proyek - biar keliatan jelas kontribusi masing-masing proyek,
            terutama pas grafik lagi nampilin gabungan "Semua Proyek" */}
        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
          {chartRows.map((d, i) => (
            <button
              key={d.project}
              onClick={() => setSelectedChartProject(d.project)}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors",
                selectedChartProject === d.project ? "border-blue-300 bg-blue-50" : "border-slate-100 bg-slate-50 hover:bg-slate-100"
              )}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PROJECT_CHIP_COLORS[i % PROJECT_CHIP_COLORS.length] }} />
              <div>
                <span className="text-[10px] font-bold text-slate-700 block leading-tight">{d.project}</span>
                <span className="text-[9px] text-slate-500 font-mono block leading-tight">
                  <span className="text-amber-600">B: {formatRupiahShort(d.Budget)}</span>
                  {' · '}
                  <span className="text-rose-600">R: {formatRupiahShort(d.Realisasi)}</span>
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Tabel ringkas + edit target budget per proyek - selalu nampilin SEMUA proyek,
            biar tetap bisa atur budget proyek lain walau grafik lagi difilter ke satu proyek */}
        <div className="overflow-x-auto border border-slate-100 rounded-xl mt-4">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 px-3">Proyek</th>
                <th className="py-2.5 px-3 text-right">Budget</th>
                <th className="py-2.5 px-3 text-right">Realisasi</th>
                <th className="py-2.5 px-3 text-center">Serapan</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {chartRows.map((d) => (
                <tr key={d.project} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-2.5 px-3 font-bold text-slate-800">{d.project}</td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {editingProject === d.project ? (
                      <CurrencyInput
                        autoFocus
                        value={editValue}
                        onChange={setEditValue}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit(d.project)}
                        className="w-32 bg-white border border-slate-200 rounded px-2 py-1 text-right text-xs font-bold"
                      />
                    ) : (
                      <span className="text-slate-600">{formatRupiah(d.Budget)}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-600">{formatRupiah(d.Realisasi)}</td>
                  <td className="py-2.5 px-3 text-center">
                    <span className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full font-bold",
                      d.pct > 100 ? "bg-rose-100 text-rose-700" : d.pct >= 80 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                    )}>
                      {d.pct}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {editingProject === d.project ? (
                      <button onClick={() => saveEdit(d.project)} className="p-1 hover:bg-emerald-50 text-emerald-600 rounded transition-colors">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button onClick={() => startEdit(d.project)} className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded transition-colors">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Rekap Invoice - READ ONLY. Datanya sama persis dengan "Pelacakan
          Invoice Klien"; di sini cuma buat lihat ringkasannya. Nambah/ubah/
          hapus invoice tetap dilakukan di tab Pelacakan Invoice Klien. */}
      <Card>
        <div className="mb-4">
          <CardTitle className="mb-0">Rekap Invoice</CardTitle>
        </div>
        <ProjectInvoiceListWidget role={role} />
      </Card>
    </div>
  );
}