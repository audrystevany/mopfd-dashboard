import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Receipt, Search } from 'lucide-react';
import { cn } from '../lib/utils';
import { Role, InvoiceData } from '../types';
import { useAppContext } from '../store';
import { REK_TUJUAN_OPTIONS, computeInvoiceFee } from '../lib/Invoicecalc';
import { api } from '../lib/api';

// ============================================================================
// Pelacakan Invoice Klien - PUSAT/MASTER data invoice (bisa diedit di sini).
// Data yang sama juga ditampilkan di "List Invoice" tiap Project, tapi di
// sana cuma recap read-only - semua tambah/ubah/hapus HARUS lewat sini.
//
// Ada 2 cara invoice kebentuk:
// 1. Manual - isi Fix Cost/Var Cost sendiri, Management Fee & Total Invoice
//    dihitung otomatis (lihat src/lib/invoiceCalc.ts).
// 2. Digenerate dari payroll karyawan Harian (lewat Gaji Harian & Kasbon) -
//    Subtotal Payroll, Management Fee (5%), & Grand Total Invoice-nya SUDAH
//    di-snapshot pas invoice dibuat, nggak ikut berubah lagi walau attendance
//    atau rate master diedit belakangan.
//
// Status invoice ngikutin alur: Draft -> Submitted -> Approved (atau Revision
// kalau ditolak/perlu diperbaiki, balik lagi jadi Draft).
// ============================================================================

const formatRupiah = (v: number) => v.toLocaleString('id-ID');

const STATUS_OPTIONS: InvoiceData['status'][] = ['Draft', 'Submitted', 'Approved', 'Revision', 'Done'];
const STATUS_BADGE: Record<InvoiceData['status'], string> = {
  Draft: 'bg-slate-100 text-slate-600',
  Submitted: 'bg-amber-100 text-amber-700',
  Approved: 'bg-emerald-100 text-emerald-700',
  Revision: 'bg-rose-100 text-rose-700',
  Done: 'bg-blue-100 text-blue-700',
};

const emptyEntry = (): InvoiceData => ({
  id: `INV-${Date.now()}`,
  tanggal: new Date().toISOString().slice(0, 10),
  kodeProject: '',
  rekTujuan: REK_TUJUAN_OPTIONS[0],
  fixCost: 0,
  varCost: 0,
  remark: '',
  status: 'Draft',
  budget: 0,
});

// Ambil Grand Total Invoice (buat "Realisasi") - prioritaskan nilai yang
// sudah di-snapshot dari payroll (grandTotalInvoice), fallback ke hitungan
// manual Fix Cost/Var Cost kalau invoice ini dibuat manual (bukan dari payroll).
function getRealisasi(e: InvoiceData): number {
  if (e.grandTotalInvoice !== undefined && e.grandTotalInvoice !== null) return e.grandTotalInvoice;
  return computeInvoiceFee(e).totalInvoice;
}

export function InvoiceWidget({ role }: { role: Role }) {
  const { invoiceList, setInvoiceList, availableProjects } = useAppContext();
  const [search, setSearch] = useState('');

  const updateEntry = (id: string, patch: Partial<InvoiceData>) => {
    const before = invoiceList.find((e) => e.id === id);
    setInvoiceList((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    api.put(`/api/invoices/${id}`, patch).catch((err) => {
      console.error('Gagal update Invoice ke backend:', err);
      if (before) setInvoiceList((prev) => prev.map((e) => (e.id === id ? before : e)));
      alert(`Gagal menyimpan perubahan Invoice ke database: ${err.message}`);
    });
  };

  const addEntry = () => {
    const newEntry = emptyEntry();
    setInvoiceList((prev) => [newEntry, ...prev]);
    api.post('/api/invoices', {
      invoiceId: newEntry.id,
      tanggal: newEntry.tanggal,
      kodeProject: newEntry.kodeProject,
      rekTujuan: newEntry.rekTujuan,
      fixCost: newEntry.fixCost,
      varCost: newEntry.varCost,
      remark: newEntry.remark,
      status: newEntry.status,
      budget: newEntry.budget,
    }).catch((err) => {
      console.error('Gagal simpan Invoice baru ke backend:', err);
      setInvoiceList((prev) => prev.filter((e) => e.id !== newEntry.id));
      alert(`Gagal menyimpan Invoice baru ke database: ${err.message}\n\nData TIDAK tersimpan.`);
    });
  };

  const removeEntry = (id: string) => {
    const before = invoiceList.find((e) => e.id === id);
    setInvoiceList((prev) => prev.filter((e) => e.id !== id));
    api.delete(`/api/invoices/${id}`).catch((err) => {
      console.error('Gagal hapus Invoice di backend:', err);
      if (before) setInvoiceList((prev) => [before, ...prev]);
      alert(`Gagal menghapus Invoice dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };

  const filtered = invoiceList.filter((e) =>
    e.kodeProject.toLowerCase().includes(search.toLowerCase()) ||
    e.remark.toLowerCase().includes(search.toLowerCase()) ||
    e.rekTujuan.toLowerCase().includes(search.toLowerCase())
  );

  const totals = useMemo(() => {
    return invoiceList.reduce(
      (acc, e) => {
        const realisasi = getRealisasi(e);
        acc.totalInvoice += realisasi;
        if (e.status === 'Approved') acc.approved += realisasi;
        else if (e.status === 'Draft') acc.draft += realisasi;
        return acc;
      },
      { totalInvoice: 0, approved: 0, draft: 0 }
    );
  }, [invoiceList]);

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-50 border border-slate-200/60 p-3 rounded-xl">
          <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Total Invoice</span>
          <span className="text-base font-mono font-bold text-slate-800 block mt-0.5">Rp {formatRupiah(totals.totalInvoice)}</span>
          <span className="text-[9px] text-slate-500 block mt-0.5">{invoiceList.length} invoice tercatat</span>
        </div>
        <div className="bg-emerald-50/50 border border-emerald-100 p-3 rounded-xl">
          <span className="text-[9px] text-emerald-600 font-bold uppercase tracking-wider block">Approved</span>
          <span className="text-base font-mono font-bold text-emerald-700 block mt-0.5">Rp {formatRupiah(totals.approved)}</span>
        </div>
        <div className="bg-slate-100 border border-slate-200 p-3 rounded-xl">
          <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Draft</span>
          <span className="text-base font-mono font-bold text-slate-700 block mt-0.5">Rp {formatRupiah(totals.draft)}</span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cari kode project / remark / rek..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
          />
        </div>
        <button
          onClick={addEntry}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Invoice
        </button>
      </div>

      {/* Tabel - inline editable, ini MASTER data (satu-satunya tempat bisa diedit) */}
      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse min-w-[1500px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-2.5 px-2 text-center w-8">No</th>
              <th className="py-2.5 px-2">Tanggal</th>
              <th className="py-2.5 px-2">Kode Project</th>
              <th className="py-2.5 px-2">Rek Tujuan</th>
              <th className="py-2.5 px-2 text-right">Fix Cost</th>
              <th className="py-2.5 px-2 text-right">Var Cost</th>
              <th className="py-2.5 px-2">Remark</th>
              <th className="py-2.5 px-2 text-right">Subtotal Payroll</th>
              <th className="py-2.5 px-2 text-right">Management Fee (5%)</th>
              <th className="py-2.5 px-2 text-right">Grand Total / Realisasi</th>
              <th className="py-2.5 px-2 text-right">Budget</th>
              <th className="py-2.5 px-2 text-right">Selisih Budget</th>
              <th className="py-2.5 px-2 text-center">Status</th>
              <th className="py-2.5 px-2 text-center w-8">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={14} className="py-8 text-center text-slate-400">Tidak ada data invoice.</td></tr>
            ) : (
              filtered.map((e, i) => {
                const fromPayroll = e.grandTotalInvoice !== undefined && e.grandTotalInvoice !== null;
                const managementFee = fromPayroll ? (e.managementFee || 0) : computeInvoiceFee(e).managementFee;
                const grandTotal = getRealisasi(e);
                const budget = e.budget || 0;
                const selisih = budget - grandTotal;
                return (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-1.5 px-2 text-center text-slate-400 font-mono">{i + 1}</td>
                    <td className="py-1.5 px-2">
                      <input
                        type="date"
                        value={e.tanggal}
                        onChange={(ev) => updateEntry(e.id, { tanggal: ev.target.value })}
                        className="w-32 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        value={e.kodeProject}
                        onChange={(ev) => updateEntry(e.id, { kodeProject: ev.target.value })}
                        className="w-28 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] font-bold text-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-400 cursor-pointer"
                      >
                        <option value="">Pilih proyek...</option>
                        {availableProjects.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        value={e.rekTujuan}
                        onChange={(ev) => updateEntry(e.id, { rekTujuan: ev.target.value })}
                        className="bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] focus:outline-none cursor-pointer"
                      >
                        {REK_TUJUAN_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input
                        type="number"
                        value={e.fixCost || ''}
                        onChange={(ev) => updateEntry(e.id, { fixCost: parseInt(ev.target.value) || 0 })}
                        disabled={fromPayroll}
                        className="w-24 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400 disabled:opacity-40"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input
                        type="number"
                        value={e.varCost || ''}
                        onChange={(ev) => updateEntry(e.id, { varCost: parseInt(ev.target.value) || 0 })}
                        disabled={fromPayroll}
                        className="w-20 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400 disabled:opacity-40"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={e.remark}
                        onChange={(ev) => updateEntry(e.id, { remark: ev.target.value })}
                        placeholder="Termin / Periode..."
                        className="w-32 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-600">
                      {fromPayroll ? formatRupiah(e.subtotalPayroll || 0) : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-500">{formatRupiah(managementFee)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-800">{formatRupiah(grandTotal)}</td>
                    <td className="py-1.5 px-2 text-right">
                      <input
                        type="number"
                        value={e.budget || ''}
                        onChange={(ev) => updateEntry(e.id, { budget: parseInt(ev.target.value) || 0 })}
                        placeholder="0"
                        className="w-24 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className={cn("py-1.5 px-2 text-right font-mono font-bold", selisih < 0 ? "text-rose-600" : "text-emerald-600")}>
                      {selisih < 0 ? '-' : '+'}{formatRupiah(Math.abs(selisih))}
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <select
                        value={e.status}
                        onChange={(ev) => updateEntry(e.id, { status: ev.target.value as InvoiceData['status'] })}
                        className={cn(
                          "px-2 py-1 rounded-full text-[10px] font-bold border-none cursor-pointer focus:outline-none",
                          STATUS_BADGE[e.status]
                        )}
                      >
                        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <button onClick={() => removeEntry(e.id)} className="p-1 hover:bg-rose-50 text-slate-300 hover:text-rose-600 rounded transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <span className="text-[9px] text-slate-400 font-medium block">
        *Invoice manual: Management Fee = 5% x (Fix Cost + Var Cost), Grand Total = Fix Cost + Var Cost + Management Fee - Pph23(2%).
        Invoice dari payroll (Gaji Harian): Subtotal Payroll & Management Fee sudah ter-snapshot pas invoice dibuat, nggak ikut berubah lagi.
        Selisih Budget = Budget - Grand Total/Realisasi (merah = over budget). Data di sini adalah PUSAT/MASTER - "List Invoice" di tiap Project cuma nampilin rekap read-only.
      </span>
    </div>
  );
}