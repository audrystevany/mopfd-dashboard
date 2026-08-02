import React, { useState } from 'react';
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
import { 
  mockAbsensi, mockInsurance, mockInvoices, mockKpi, 
  mockRecruitment, mockManpower
} from '../data';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';
import { generateMonthlyBudgetTrend } from '../lib/budgetChart';

export function SalaryWidget({ role }: { role: Role }) {
  const { manpowerList, projectBudgets } = useAppContext();
  const [selectedManpowerId, setSelectedManpowerId] = useState<string>("");

  if (role === 'Project Manager' || role === 'Manpower / Staff') return null;

  // Real-time payroll calculation from manpowerList
  const totalEmployees = manpowerList.length;
  const baseSalaryTotal = manpowerList.reduce((sum, m) => sum + (m.basicSalary || 0), 0);
  const allowancesTotal = manpowerList.reduce((sum, m) => sum + (m.allowance || 0), 0);
  const overtimeTotal = manpowerList.reduce((sum, m) => sum + ((m.overtimeHours || 0) * (m.overtimeRate || 0)), 0);
  const netPayrollTotal = baseSalaryTotal + allowancesTotal + overtimeTotal;

  // Total budget seluruh proyek - SUMBER YANG SAMA dipakai di Finance Project,
  // jadi grafik di sini otomatis konsisten dengan grafik di Finance Project.
  const DEFAULT_BUDGET = 120000000;
  const projects = Array.from(new Set(manpowerList.map((m) => m.project))).filter(Boolean);
  const totalBudgetAllProjects = projects.reduce((sum, p) => sum + (projectBudgets[p] ?? DEFAULT_BUDGET), 0);
  const monthlyTrend = generateMonthlyBudgetTrend(totalBudgetAllProjects, netPayrollTotal, 20260731);

  const selectedManpower = manpowerList.find(m => m.id === selectedManpowerId);

  // Simulated pay slip calculations
  const calcSlip = (m: Manpower) => {
    const basic = m.basicSalary || 0;
    const allowance = m.allowance || 0;
    const ot = (m.overtimeHours || 0) * (m.overtimeRate || 0);
    const gross = basic + allowance + ot;
    const bpjsTk = Math.round(basic * 0.02); // 2% simulation
    const bpjsKes = Math.round(basic * 0.01); // 1% simulation
    const deductions = bpjsTk + bpjsKes;
    const net = gross - deductions;
    return { basic, allowance, ot, gross, bpjsTk, bpjsKes, deductions, net };
  };

  return (
    <div className="space-y-6">
      {/* Dynamic Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Manpower Terbayar</span>
          <span className="text-lg font-bold text-slate-800 block mt-1">{totalEmployees} Karyawan</span>
          <span className="text-[9px] text-emerald-600 font-semibold block mt-1">● 100% On-time</span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Gaji Pokok</span>
          <span className="text-lg font-mono font-bold text-slate-800 block mt-1">Rp {baseSalaryTotal.toLocaleString()}</span>
          <span className="text-[9px] text-slate-500 block mt-1">Sebelum tunjangan & overtime</span>
        </div>
        <div className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Realisasi Overtime (Lembur)</span>
          <span className="text-lg font-mono font-bold text-blue-600 block mt-1">Rp {overtimeTotal.toLocaleString()}</span>
          <span className="text-[9px] text-slate-500 block mt-1">Terekap otomatis dari absensi</span>
        </div>
        <div className="bg-blue-50/40 border border-blue-100 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-blue-500 font-bold uppercase tracking-wider block">Total Alokasi Payroll</span>
          <span className="text-lg font-mono font-bold text-blue-700 block mt-1">Rp {netPayrollTotal.toLocaleString()}</span>
          <span className="text-[9px] text-blue-600 font-medium block mt-1">Konsolidasian Bulan Ini</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart View */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/60 p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Perbandingan Budget vs Realisasi</h4>
                <p className="text-[10px] text-slate-400">Analisis pengeluaran upah 12 bulan terakhir</p>
              </div>
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">Consolidated</span>
            </div>
            <div className="h-[210px] w-full">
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

          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-[10px] text-slate-400 leading-relaxed">
              *Catatan: Grafik disesuaikan secara dinamis. Anggaran bulan berjalan didasarkan pada target direksi sedangkan biaya aktual dihitung secara langsung dari upah riil karyawan + jam lembur.
            </p>
          </div>
        </div>

        {/* Individual Payslip Viewer */}
        <div className="bg-slate-50 rounded-xl border border-slate-200/60 p-5 flex flex-col justify-between shadow-xs">
          <div className="space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Payslip Digital Karyawan</h4>
              <p className="text-[10px] text-slate-400 mt-0.5">Pilih karyawan untuk meninjau rincian upah individual</p>
            </div>

            <div>
              <select
                value={selectedManpowerId}
                onChange={(e) => setSelectedManpowerId(e.target.value)}
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">-- Pilih Karyawan --</option>
                {manpowerList.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                ))}
              </select>
            </div>

            {selectedManpower ? (
              (() => {
                const slip = calcSlip(selectedManpower);
                return (
                  <div className="space-y-3 bg-white p-3.5 rounded-xl border border-slate-100 shadow-xs">
                    <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-100">
                      <div className="overflow-hidden">
                        <span className="font-bold text-slate-800 block truncate">{selectedManpower.name}</span>
                        <span className="text-[9px] text-slate-400 block font-mono truncate">{selectedManpower.id} • {selectedManpower.project}</span>
                      </div>
                      <span className="text-[10px] bg-slate-100 font-bold px-2 py-0.5 rounded text-slate-600 font-mono shrink-0">SLIP-JUL</span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Gaji Pokok:</span>
                        <span className="font-mono text-slate-700">Rp {slip.basic.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Tunjangan Harian:</span>
                        <span className="font-mono text-slate-700">Rp {slip.allowance.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Lembur ({selectedManpower.overtimeHours} jam):</span>
                        <span className="font-mono text-blue-600">Rp {slip.ot.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-dashed border-slate-100 text-slate-500">
                        <span>Bruto / Gross Pay:</span>
                        <span className="font-mono text-slate-800 font-semibold">Rp {slip.gross.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-rose-500 pl-2">
                        <span>BPJS TK (2%):</span>
                        <span>-Rp {slip.bpjsTk.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-rose-500 pl-2">
                        <span>BPJS Kes (1%):</span>
                        <span>-Rp {slip.bpjsKes.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-slate-100 font-bold text-slate-900">
                        <span>Saku Bersih (NTHP):</span>
                        <span className="font-mono text-emerald-600">Rp {slip.net.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="text-center py-10 bg-white border border-dashed border-slate-200 rounded-xl">
                <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-400 max-w-[180px] mx-auto leading-relaxed">
                  Silakan pilih nama karyawan di atas untuk melihat detail payslip upah mereka.
                </p>
              </div>
            )}
          </div>

          {selectedManpower && (
            <button
              type="button"
              onClick={() => alert(`Slip gaji digital untuk ${selectedManpower.name} berhasil di-generate ke file PDF.`)}
              className="w-full mt-4 bg-slate-900 text-white text-xs font-bold py-2 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer border-0"
            >
              Unduh Slip Gaji PDF
            </button>
          )}
        </div>
      </div>
    </div>
  );
}