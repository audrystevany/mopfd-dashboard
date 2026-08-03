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
import { Role, Manpower, InvoiceData } from '../types';
import { REK_TUJUAN_OPTIONS } from '../lib/Invoicecalc';

export function FeeCalculatorWidget({ role }: { role: Role }) {
  const { manpowerList, invoiceList, setInvoiceList, availableProjects: refProjects } = useAppContext();
  const [selectedProject, setSelectedProject] = useState<string>(refProjects[0] || "Project Site Alpha");
  const [customProjectCost, setCustomProjectCost] = useState<string>("100000000");
  const [overheadCostStr, setOverheadCostStr] = useState<string>("15000000"); // Default overhead IDR 15,000,000
  const [invoiceStatus, setInvoiceStatus] = useState<'idle' | 'generated'>('idle');
  const [generatedInvoiceId, setGeneratedInvoiceId] = useState<string>("");

  if (role === 'Manpower / Staff') return null;

  // Filter manpower belonging to the selected project
  const projectManpower = manpowerList.filter(m => m.project === selectedProject);

  // Calculate real manpower cost of this project
  const manpowerCost = projectManpower.reduce((sum, m) => {
    const basic = m.basicSalary || 0;
    const allowance = m.allowance || 0;
    const ot = (m.overtimeHours || 0) * (m.overtimeRate || 0);
    return sum + basic + allowance + ot;
  }, 0);

  const overheadCost = parseInt(overheadCostStr) || 0;
  
  // Choose between real project manpower cost or custom input cost
  const baseCost = customProjectCost ? (parseInt(customProjectCost) || 0) : (manpowerCost + overheadCost);
  
  const feeRate = 0.05; // Strict 5% Management Fee
  const managementFee = baseCost * feeRate;
  const grandTotal = baseCost + managementFee;

  const handleGenerateInvoice = () => {
    // Berdasarkan angka tertinggi yang beneran ada, bukan jumlah baris - biar
    // nggak nabrak ID yang udah kepakai di database.
    const maxInvNum = invoiceList.reduce((max, inv) => {
      const match = inv.id.match(/INV-2026-(\d+)/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    const invId = `INV-2026-${String(maxInvNum + 1).padStart(3, '0')}`;

    const newInvoice: InvoiceData = {
      id: invId,
      tanggal: new Date().toISOString().slice(0, 10),
      kodeProject: selectedProject,
      rekTujuan: REK_TUJUAN_OPTIONS[0],
      fixCost: Math.round(baseCost),
      varCost: 0,
      remark: 'Invoice Proyeksi & Management Fee',
      status: 'Belum Terbayar',
    };

    setInvoiceList([newInvoice, ...invoiceList]);
    setGeneratedInvoiceId(invId);
    setInvoiceStatus('generated');

    fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoiceId: newInvoice.id,
        tanggal: newInvoice.tanggal,
        kodeProject: newInvoice.kodeProject,
        rekTujuan: newInvoice.rekTujuan,
        fixCost: newInvoice.fixCost,
        varCost: newInvoice.varCost,
        remark: newInvoice.remark,
        status: newInvoice.status,
      }),
    }).catch(() => {
      console.warn('Gagal simpan Invoice baru ke backend - data cuma ada di tampilan ini, hilang kalau di-refresh.');
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">Kalkulator Proyeksi & Management Fee 5%</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Mengkoneksikan pengeluaran lapangan riil dengan perhitungan biaya manajemen 5% standar komersial.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 self-start">
          <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full border border-blue-100">
            FEE SCALE: Strict 5.0%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Input Fields */}
        <div className="lg:col-span-2 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Pilih Proyek Lapangan (Real-Time Sync)</label>
            <select
              value={selectedProject}
              onChange={(e) => {
                setSelectedProject(e.target.value);
                setCustomProjectCost("");
                setInvoiceStatus('idle');
              }}
              className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer"
            >
              {refProjects.map((p) => {
                const clientLabel = p === 'Project Site Alpha' ? 'PT Alpha Nusantara' :
                  p === 'Project Site Beta' ? 'PT Beta Engineering' :
                  p === 'Project Site Delta' ? 'CV Delta Resources' :
                  p === 'HQ Operations' ? 'Internal HQ Corporate' : 'Klien Kemitraan Proyek';
                return <option key={p} value={p}>{p} ({clientLabel})</option>;
              })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">A. Biaya Manpower Proyek (Hasil Absensi & Gaji)</label>
              <div className="w-full bg-slate-100/80 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-700 flex items-center justify-between">
                <span>Total Gaji & OT:</span>
                <span>Rp {manpowerCost.toLocaleString()}</span>
              </div>
              <span className="text-[10px] text-slate-400 block mt-1">Dihitung otomatis dari upah rincian {projectManpower.length} orang aktif di proyek ini.</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">B. Biaya Operasional / Overhead Lainnya (IDR)</label>
              <input
                type="number"
                value={overheadCostStr}
                onChange={(e) => {
                  setOverheadCostStr(e.target.value);
                  setInvoiceStatus('idle');
                }}
                placeholder="E.g. Material, Mobilisasi..."
                className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl px-3.5 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono font-bold text-slate-700"
              />
              <span className="text-[10px] text-slate-400 block mt-1">Biaya non-gaji seperti sewa alat, akomodasi, katering, dll.</span>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Atau Gunakan Pengeluaran Kustom (Manual Cost Override)</label>
              {customProjectCost && (
                <button
                  type="button"
                  onClick={() => setCustomProjectCost("")}
                  className="text-[10px] text-rose-500 font-bold hover:underline bg-transparent border-0 cursor-pointer"
                >
                  Gunakan Biaya Real
                </button>
              )}
            </div>
            <input
              type="number"
              value={customProjectCost}
              onChange={(e) => {
                setCustomProjectCost(e.target.value);
                setInvoiceStatus('idle');
              }}
              placeholder="Masukkan total biaya proyek manual (Mengabaikan hitung otomatis di atas)"
              className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono font-bold text-slate-700 placeholder:text-slate-400 placeholder:font-sans"
            />
          </div>
        </div>

        {/* Right Financial Calculation Card */}
        <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col justify-between border border-slate-800 shadow-lg min-h-[260px]">
          <div>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">RINGKASAN ESTIMASI PENAGIHAN</span>
            
            <div className="space-y-4 mt-4">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Biaya Proyek Bersih (Net Cost):</span>
                <span className="font-mono font-bold">Rp {baseCost.toLocaleString()}</span>
              </div>

              <div className="flex justify-between items-center bg-blue-950/40 p-2.5 rounded-lg border border-blue-900/30">
                <div className="text-xs font-semibold text-blue-300">
                  <span>Management Fee (5%)</span>
                  <span className="block text-[8px] text-slate-400 mt-0.5">Standard Margin Keuntungan</span>
                </div>
                <span className="font-mono font-bold text-blue-400 text-sm">Rp {managementFee.toLocaleString()}</span>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-between items-baseline">
                <span className="text-xs text-slate-400 font-bold">TOTAL TAGIHAN KLIEN:</span>
                <span className="font-mono text-xl font-extrabold text-emerald-400">Rp {grandTotal.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="mt-6">
            {invoiceStatus === 'idle' ? (
              <button
                type="button"
                onClick={handleGenerateInvoice}
                className="w-full bg-emerald-500 text-slate-950 text-xs font-black py-2.5 rounded-xl hover:bg-emerald-400 transition-all cursor-pointer shadow-lg shadow-emerald-500/10 text-center block border-0"
              >
                Terbitkan Invoice Klien (Sync)
              </button>
            ) : (
              <div className="space-y-2">
                <div className="bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-xl text-center text-xs text-emerald-400 font-semibold">
                  ✓ Invoice {generatedInvoiceId} Berhasil Diterbitkan!
                </div>
                <p className="text-[9px] text-slate-400 text-center">
                  Detail nominal otomatis tersinkron ke tab 'Pelacakan Invoice'.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}