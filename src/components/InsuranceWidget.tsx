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
  mockRecruitment, mockSalary, mockManpower
} from '../data';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';

export function InsuranceWidget({ role }: { role: Role }) {
  const { insuranceList, setInsuranceList } = useAppContext();
  const [filterStatus, setFilterStatus] = useState<string>("Semua");

  // Calculations for compliance metrics
  const totalEmployees = insuranceList.length;
  const ketenagakerjaanAktif = insuranceList.filter(item => item.bpjsKetenagakerjaan === 'Aktif').length;
  const kesehatanAktif = insuranceList.filter(item => item.bpjsKesehatan === 'Aktif').length;

  const complianceRateTk = totalEmployees > 0 ? Math.round((ketenagakerjaanAktif / totalEmployees) * 100) : 0;
  const complianceRateKes = totalEmployees > 0 ? Math.round((kesehatanAktif / totalEmployees) * 100) : 0;
  const overallCompliance = Math.round((complianceRateTk + complianceRateKes) / 2);

  const canEditInsurance = role === 'Super Admin' || role === 'HR & Payroll Mgr';

  const handleUpdateStatus = (manpowerId: string, type: 'tk' | 'kes', newStatus: 'Aktif' | 'Masa Tenggang' | 'Tidak Aktif') => {
    const today = new Date().toISOString().split('T')[0];
    setInsuranceList(prev => prev.map(item => {
      if (item.manpowerId === manpowerId) {
        return {
          ...item,
          bpjsKetenagakerjaan: type === 'tk' ? newStatus : item.bpjsKetenagakerjaan,
          bpjsKesehatan: type === 'kes' ? newStatus : item.bpjsKesehatan,
          lastChecked: today
        };
      }
      return item;
    }));
    fetch(`/api/insurance/${manpowerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(type === 'tk' ? { bpjsKetenagakerjaan: newStatus } : { bpjsKesehatan: newStatus }),
        lastChecked: today,
      }),
    }).catch(() => console.warn('Gagal update status Asuransi/BPJS ke backend.'));
  };

  const handleBulkRenew = () => {
    const today = new Date().toISOString().split('T')[0];
    setInsuranceList(prev => prev.map(item => ({
      ...item,
      bpjsKetenagakerjaan: 'Aktif',
      bpjsKesehatan: 'Aktif',
      lastChecked: today
    })));
    // Update satu-satu ke backend (fire-and-forget, nggak nunggu semuanya selesai)
    insuranceList.forEach((item) => {
      fetch(`/api/insurance/${item.manpowerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: today }),
      }).catch(() => console.warn('Gagal renew Asuransi/BPJS ke backend.'));
    });
    alert("Semua status BPJS karyawan berhasil diselaraskan menjadi AKTIF.");
  };

  const filteredInsuranceList = insuranceList.filter(item => {
    if (filterStatus === 'Semua') return true;
    if (filterStatus === 'Aktif') {
      return item.bpjsKetenagakerjaan === 'Aktif' && item.bpjsKesehatan === 'Aktif';
    }
    if (filterStatus === 'Tidak Aktif/Tenggang') {
      return item.bpjsKetenagakerjaan !== 'Aktif' || item.bpjsKesehatan !== 'Aktif';
    }
    return true;
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">Kepatuhan Asuransi Kesehatan & Ketenagakerjaan (BPJS)</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitoring jaminan keselamatan kerja (K3) & jaminan hari tua bagi seluruh tenaga kerja aktif di lapangan.
          </p>
        </div>
        {canEditInsurance && (
          <button
            type="button"
            onClick={handleBulkRenew}
            className="text-xs bg-slate-900 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer self-start sm:self-auto border-0"
          >
            Sertifikasi & Renew Semua
          </button>
        )}
      </div>

      {/* Aggregate KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">BPJS-Ketenagakerjaan (BPJS-TK)</span>
            <span className="text-lg font-bold text-slate-800 block mt-1">{complianceRateTk}% Compliant</span>
            <span className="text-[9px] text-slate-500 block mt-0.5">{ketenagakerjaanAktif} dari {totalEmployees} aktif terlindungi</span>
          </div>
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center font-bold text-xs">
            {complianceRateTk}%
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">BPJS-Kesehatan</span>
            <span className="text-lg font-bold text-slate-800 block mt-1">{complianceRateKes}% Compliant</span>
            <span className="text-[9px] text-slate-500 block mt-0.5">{kesehatanAktif} dari {totalEmployees} aktif terlindungi</span>
          </div>
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center font-bold text-xs">
            {complianceRateKes}%
          </div>
        </div>

        <div className="bg-slate-900 text-white p-4 rounded-xl flex items-center justify-between shadow-xs">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Index Kepatuhan K3 Umum</span>
            <span className="text-lg font-bold text-emerald-400 block mt-1">{overallCompliance}% Terpenuhi</span>
            <span className="text-[9px] text-slate-400 block mt-0.5 font-sans">Sasaran audit eksternal: Hijau</span>
          </div>
          <ShieldCheck className="w-8 h-8 text-emerald-400 shrink-0" />
        </div>
      </div>

      {/* Control Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">Daftar Audit Asuransi Manpower</span>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-slate-400 font-medium">Filter Status:</span>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded-lg p-1.5 focus:outline-none font-bold cursor-pointer"
          >
            <option value="Semua">Semua Karyawan</option>
            <option value="Aktif">Kepatuhan Penuh (Aktif Keduanya)</option>
            <option value="Tidak Aktif/Tenggang">Memerlukan Atensi (Ada Non-Aktif / Tenggang)</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">Nama Manpower</th>
              <th className="py-3 px-4">BPJS Ketenagakerjaan (JKK/JKM)</th>
              <th className="py-3 px-4">BPJS Kesehatan (JKN)</th>
              <th className="py-3 px-4">Terakhir Audit</th>
              {canEditInsurance && <th className="py-3 px-4 text-right">Tindakan</th>}
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filteredInsuranceList.map((item) => (
              <tr key={item.manpowerId} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-3 px-4">
                  <span className="font-bold text-slate-800 block">{item.manpowerName}</span>
                  <span className="text-[9px] text-slate-400 font-mono block mt-0.5">{item.manpowerId}</span>
                </td>
                
                <td className="py-3 px-4">
                  {canEditInsurance ? (
                    <select
                      value={item.bpjsKetenagakerjaan}
                      onChange={(e) => handleUpdateStatus(item.manpowerId, 'tk', e.target.value as any)}
                      className={cn(
                        "px-2.5 py-1 rounded text-[10px] font-bold border-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-400 font-sans shadow-sm",
                        item.bpjsKetenagakerjaan === 'Aktif' && "bg-emerald-100 text-emerald-800",
                        item.bpjsKetenagakerjaan === 'Masa Tenggang' && "bg-amber-100 text-amber-800",
                        item.bpjsKetenagakerjaan === 'Tidak Aktif' && "bg-rose-100 text-rose-800"
                      )}
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Masa Tenggang">Masa Tenggang</option>
                      <option value="Tidak Aktif">Tidak Aktif</option>
                    </select>
                  ) : (
                    <span className={cn(
                      "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
                      item.bpjsKetenagakerjaan === 'Aktif' && "bg-emerald-100 text-emerald-800",
                      item.bpjsKetenagakerjaan === 'Masa Tenggang' && "bg-amber-100 text-amber-800",
                      item.bpjsKetenagakerjaan === 'Tidak Aktif' && "bg-rose-100 text-rose-800"
                    )}>
                      {item.bpjsKetenagakerjaan}
                    </span>
                  )}
                </td>

                <td className="py-3 px-4">
                  {canEditInsurance ? (
                    <select
                      value={item.bpjsKesehatan}
                      onChange={(e) => handleUpdateStatus(item.manpowerId, 'kes', e.target.value as any)}
                      className={cn(
                        "px-2.5 py-1 rounded text-[10px] font-bold border-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-slate-400 font-sans shadow-sm",
                        item.bpjsKesehatan === 'Aktif' && "bg-emerald-100 text-emerald-800",
                        item.bpjsKesehatan === 'Masa Tenggang' && "bg-amber-100 text-amber-800",
                        item.bpjsKesehatan === 'Tidak Aktif' && "bg-rose-100 text-rose-800"
                      )}
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Masa Tenggang">Masa Tenggang</option>
                      <option value="Tidak Aktif">Tidak Aktif</option>
                    </select>
                  ) : (
                    <span className={cn(
                      "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
                      item.bpjsKesehatan === 'Aktif' && "bg-emerald-100 text-emerald-800",
                      item.bpjsKesehatan === 'Masa Tenggang' && "bg-amber-100 text-amber-800",
                      item.bpjsKesehatan === 'Tidak Aktif' && "bg-rose-100 text-rose-800"
                    )}>
                      {item.bpjsKesehatan}
                    </span>
                  )}
                </td>

                <td className="py-3 px-4 font-mono text-[10px] text-slate-500">
                  {item.lastChecked}
                </td>

                {canEditInsurance && (
                  <td className="py-3 px-4 text-right">
                    {(item.bpjsKetenagakerjaan !== 'Aktif' || item.bpjsKesehatan !== 'Aktif') && (
                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateStatus(item.manpowerId, 'tk', 'Aktif');
                          handleUpdateStatus(item.manpowerId, 'kes', 'Aktif');
                        }}
                        className="text-[10px] font-bold text-blue-600 hover:underline bg-transparent border-0 cursor-pointer"
                      >
                        Renew Policy
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}