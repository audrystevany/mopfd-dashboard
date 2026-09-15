import React, { useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { CurrencyInput } from './CurrencyInput';
import { Role, InvoiceData } from '../types';
import { resolveHarianRate, resolveBulananRate } from '../lib/rateResolver';
import { REK_TUJUAN_OPTIONS } from '../lib/Invoicecalc';

// ============================================================================
// Finance Project - Bagian A (pilih proyek, Advance otomatis dari Budget -
// Realisasi proyek itu) + Bagian B (Biaya Operasional - tabel 8 baris manual:
// Posisi/Unit/Qty/Gaji/Total). Management Fee dihitung otomatis dari Advance +
// Grand Total Biaya Operasional, dikali 5%.
//
// HANYA Advance yang konek ke data proyek (projectBudgets + realisasi manpower
// proyek itu) - kalau Budget/Realisasi proyek berubah, Advance ikut ke-update
// otomatis. Biaya Operasional (Posisi/Unit/Qty/Gaji) TETAP manual, nggak
// terhubung ke data proyek apapun.
//
// Formula:
// - Grand Total Biaya Ops = Subtotal Tabel (Qty x Gaji) + (-1 x Advance)
// - Management Fee = Grand Total Biaya Ops x 5%
// - Total Tagihan Klien = Grand Total Biaya Ops + Management Fee
// ============================================================================

const ROWS_COUNT = 9;

type UnitType = 'Mandays' | 'Manmonth';

interface OperationalRow {
  position: string;
  unit: UnitType;
  qty: string;
  gaji: string;
}

const emptyRow = (): OperationalRow => ({ position: '', unit: 'Mandays', qty: '', gaji: '' });

const formatRupiah = (v: number) => `Rp ${Math.round(v).toLocaleString('id-ID')}`;

export function FeeCalculatorWidget({ role }: { role: Role }) {
  const { manpowerList, employees, projectHistory, rateHistory, salaryHistory, invoiceList, setInvoiceList, availableProjects: refProjects, availableRoles: refRoles, projectBudgets } = useAppContext();
  const [selectedProject, setSelectedProject] = useState<string>(refProjects[0] || "Project Site Alpha");
  const [operationalRows, setOperationalRows] = useState<OperationalRow[]>(
    Array.from({ length: ROWS_COUNT }, emptyRow)
  );
  const [invoiceStatus, setInvoiceStatus] = useState<'idle' | 'generated'>('idle');
  const [generatedInvoiceId, setGeneratedInvoiceId] = useState<string>("");

  if (role === 'Manpower / Staff') return null;

  const updateRow = (idx: number, patch: Partial<OperationalRow>) => {
    setOperationalRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
    setInvoiceStatus('idle');
  };

  // ---- Bagian A: Advance = Budget - Realisasi proyek ini (SATU-SATUNYA yang
  // konek ke data proyek - definisi sama persis kayak di Finance Project /
  // Dashboard Eksekutif, biar konsisten) ----
  const budget = projectBudgets[selectedProject] ?? 0;
  const realisasi = useMemo(() => {
    // Keanggotaan proyek sekarang bisa CONCURRENT (1 karyawan aktif di lebih
    // dari 1 proyek) - jadi jangan cuma andalkan Manpower.project (field
    // tunggal, cuma "proyek utama"). Anggota = punya placement aktif di
    // proyek ini, ATAU (kalau belum pernah punya placement sama sekali di
    // manapun) Manpower.project-nya cocok - biar data lama yang belum
    // sempat dicatat di projectHistory tetap kehitung, sama seperti pola
    // yang sudah dipakai di Absensi/Tim Proyek.
    const membersInProject = new Set(
      projectHistory.filter((p) => p.project === selectedProject && p.isActive).map((p) => p.manpowerId)
    );
    return manpowerList
      .filter((m) => {
        const hasAnyPlacement = projectHistory.some((p) => p.manpowerId === m.id);
        return membersInProject.has(m.id) || (!hasAnyPlacement && m.project === selectedProject);
      })
      .reduce((sum, m) => {
        const emp = employees.find((e) => e.id === m.id);
        const todayStr = new Date().toISOString().slice(0, 10);
        if (emp?.employeeType === 'Harian') {
          const rate = resolveHarianRate(emp, rateHistory, m.id, todayStr, selectedProject);
          const ot = (m.overtimeHours || 0) * rate.overtimeRate;
          return sum + rate.allowance + ot;
        }
        const monthStr = todayStr.slice(0, 7);
        const rate = resolveBulananRate(emp, salaryHistory, m.id, monthStr, selectedProject);
        const ot = (m.overtimeHours || 0) * rate.overtimeRate;
        return sum + rate.amount + rate.allowance + ot;
      }, 0);
  }, [manpowerList, employees, projectHistory, rateHistory, salaryHistory, selectedProject]);
  const advance = budget - realisasi;

  // ---- Bagian B: Biaya Operasional - 9 baris manual, Total = Qty x Gaji ----
  const rowTotals = operationalRows.map((r) => (parseFloat(r.qty) || 0) * (parseFloat(r.gaji) || 0));
  const rawTableTotal = rowTotals.reduce((sum, t) => sum + t, 0);

  // ---- Grand Biaya Ops = total tabel + (-1 x Advance) - ini yang jadi basis
  // buat Management Fee, BUKAN jumlah tabel mentah lagi ----
  const grandTotalOperasional = rawTableTotal + (-1 * advance);

  // ---- Management Fee = Grand Biaya Ops x 5% ----
  const managementFee = grandTotalOperasional * 0.05;

  // ---- Total Tagihan Klien = Grand Biaya Ops + Management Fee ----
  const grandTotalInvoiceValue = grandTotalOperasional + managementFee;

  const handleGenerateInvoice = () => {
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
      fixCost: Math.round(grandTotalOperasional),
      varCost: 0,
      remark: 'Invoice Biaya Operasional & Management Fee',
      status: 'Draft',
      managementFee: Math.round(managementFee),
      grandTotalInvoice: Math.round(grandTotalInvoiceValue),
      budget: Math.round(budget),
      realisasi: Math.round(grandTotalInvoiceValue),
      selisihBudget: Math.round(budget - grandTotalInvoiceValue),
    };

    setInvoiceList([newInvoice, ...invoiceList]);
    setGeneratedInvoiceId(invId);
    setInvoiceStatus('generated');

    api.post('/api/invoices', {
      invoiceId: newInvoice.id,
      tanggal: newInvoice.tanggal,
      kodeProject: newInvoice.kodeProject,
      rekTujuan: newInvoice.rekTujuan,
      fixCost: newInvoice.fixCost,
      varCost: newInvoice.varCost,
      remark: newInvoice.remark,
      status: newInvoice.status,
      managementFee: newInvoice.managementFee,
      grandTotalInvoice: newInvoice.grandTotalInvoice,
      budget: newInvoice.budget,
      realisasi: newInvoice.realisasi,
      selisihBudget: newInvoice.selisihBudget,
    }).catch((err) => {
      console.error('Gagal simpan Invoice baru ke backend:', err);
      setInvoiceList((prev) => prev.filter((e) => e.id !== newInvoice.id));
      alert(`Gagal menyimpan Invoice ke database: ${err.message}\n\nData TIDAK tersimpan.`);
      setInvoiceStatus('idle');
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">Biaya Operasional & Management Fee 5%</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Advance otomatis dari Budget - Realisasi proyek. Biaya Operasional diisi manual per posisi.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 self-start">
          <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full border border-blue-100">
            FEE SCALE: Strict 5.0%
          </span>
        </div>
      </div>

      {/* ============ BAGIAN A ============ */}
      <div>
        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Bagian A - Proyek & Advance</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Pilih Proyek</label>
            <select
              value={selectedProject}
              onChange={(e) => { setSelectedProject(e.target.value); setInvoiceStatus('idle'); }}
              className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer"
            >
              {refProjects.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <span className="text-[9px] text-slate-400 block mt-1">Budget: {formatRupiah(budget)} &middot; Realisasi: {formatRupiah(realisasi)}</span>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Advance (Budget - Realisasi)</label>
            <div className={cn(
              "w-full border rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold",
              advance < 0 ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-emerald-50 border-emerald-200 text-emerald-700"
            )}>
              {advance < 0 ? '-' : '+'}{formatRupiah(Math.abs(advance))}
            </div>
            <span className="text-[9px] text-slate-400 block mt-1">
              {advance < 0 ? 'Over budget - Realisasi lebih besar dari Budget' : 'Masih ada sisa budget'}
            </span>
          </div>
        </div>
      </div>

      {/* ============ BAGIAN B ============ */}
      <div>
        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Bagian B - Biaya Operasional</h4>
        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 px-3 w-8 text-center">No</th>
                <th className="py-2.5 px-3">Posisi</th>
                <th className="py-2.5 px-3">Unit</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Gaji</th>
                <th className="py-2.5 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {operationalRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-1.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                  <td className="py-1.5 px-3">
                    <select
                      value={row.position}
                      onChange={(e) => updateRow(idx, { position: e.target.value })}
                      className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-400 cursor-pointer"
                    >
                      <option value="">Pilih posisi...</option>
                      {refRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="py-1.5 px-3">
                    <select
                      value={row.unit}
                      onChange={(e) => updateRow(idx, { unit: e.target.value as UnitType })}
                      className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-400 cursor-pointer"
                    >
                      <option value="Mandays">Mandays</option>
                      <option value="Manmonth">Manmonth</option>
                    </select>
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    <input
                      type="number"
                      min="0"
                      value={row.qty}
                      onChange={(e) => updateRow(idx, { qty: e.target.value })}
                      placeholder="0"
                      className="w-20 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                    />
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    <CurrencyInput
                      placeholder="0"
                      className="w-28 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                      value={row.gaji}
                      onChange={(v) => updateRow(idx, { gaji: v })}
                    />
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-800">
                    {rowTotals[idx] > 0 ? formatRupiah(rowTotals[idx]) : <span className="text-slate-300">-</span>}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/50 border-t border-slate-200">
                <td colSpan={5} className="py-2 px-3 text-right text-[10px] font-bold text-slate-400">Subtotal Tabel (Qty x Gaji)</td>
                <td className="py-2 px-3 text-right text-xs font-mono font-bold text-slate-500">{formatRupiah(rawTableTotal)}</td>
              </tr>
              <tr className="bg-slate-50 border-t border-slate-200">
                <td colSpan={5} className="py-2.5 px-3 text-right text-xs font-bold text-slate-600">Grand Total Biaya Operasional (+ (-1 x Advance))</td>
                <td className="py-2.5 px-3 text-right text-sm font-mono font-extrabold text-slate-900">{formatRupiah(grandTotalOperasional)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* ============ RINGKASAN & AKSI ============ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Grand Total Biaya Ops</span>
            <span className="text-sm font-mono font-bold text-slate-800 block mt-0.5">{formatRupiah(grandTotalOperasional)}</span>
          </div>
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
            <span className="text-[9px] font-bold text-blue-500 uppercase tracking-wider block">Management Fee (5%)</span>
            <span className="text-sm font-mono font-bold text-blue-700 block mt-0.5">{formatRupiah(managementFee)}</span>
          </div>
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-wider block">Total Tagihan Klien</span>
            <span className="text-sm font-mono font-bold text-emerald-700 block mt-0.5">{formatRupiah(grandTotalInvoiceValue)}</span>
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col justify-center">
          {invoiceStatus === 'idle' ? (
            <button
              type="button"
              onClick={handleGenerateInvoice}
              className="w-full bg-emerald-500 text-slate-950 text-xs font-black py-2.5 rounded-xl hover:bg-emerald-400 transition-all cursor-pointer shadow-lg shadow-emerald-500/10 text-center border-0 flex items-center justify-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" /> Terbitkan Invoice Klien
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
      <span className="text-[9px] text-slate-400 font-medium block">
        *Grand Total Biaya Ops = Subtotal Tabel + (-1 x Advance). Management Fee = Grand Total Biaya Ops x 5%. Total Tagihan Klien = Grand Total Biaya Ops + Management Fee.
      </span>
    </div>
  );
}