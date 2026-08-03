import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Receipt, Search } from 'lucide-react';
import { cn } from '../lib/utils';
import { Role, InvoiceData } from '../types';
import { useAppContext } from '../store';
import { REK_TUJUAN_OPTIONS, computeInvoiceFee } from '../lib/Invoicecalc';

// ============================================================================
// Pelacakan Invoice Klien - PUSAT/MASTER data invoice (bisa diedit di sini).
// Data yang sama juga ditampilkan di "List Invoice" tiap Project, tapi di
// sana cuma recap read-only - semua tambah/ubah/hapus HARUS lewat sini.
// Format & rumus disamakan (lihat src/lib/invoiceCalc.ts):
//   Management Fee = 5% x (Fix Cost + Var Cost)
//   Pph23 (2%)      = 2% x Management Fee
//   Total Invoice   = Fix Cost + Var Cost + Management Fee - Pph23
// ============================================================================

const formatRupiah = (v: number) => v.toLocaleString('id-ID');

const emptyEntry = (): InvoiceData => ({
  id: `INV-${Date.now()}`,
  tanggal: new Date().toISOString().slice(0, 10),
  kodeProject: '',
  rekTujuan: REK_TUJUAN_OPTIONS[0],
  fixCost: 0,
  varCost: 0,
  remark: '',
  status: 'Belum Terbayar',
});

export function InvoiceWidget({ role }: { role: Role }) {
  const { invoiceList, setInvoiceList } = useAppContext();
  const [search, setSearch] = useState('');

  const updateEntry = (id: string, patch: Partial<InvoiceData>) => {
    setInvoiceList((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    fetch(`/api/invoices/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {
      console.warn('Gagal update Invoice ke backend.');
    });
  };

  const addEntry = () => {
    const newEntry = emptyEntry();
    setInvoiceList((prev) => [newEntry, ...prev]);
    fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoiceId: newEntry.id,
        tanggal: newEntry.tanggal,
        kodeProject: newEntry.kodeProject,
        rekTujuan: newEntry.rekTujuan,
        fixCost: newEntry.fixCost,
        varCost: newEntry.varCost,
        remark: newEntry.remark,
        status: newEntry.status,
      }),
    }).catch(() => {
      console.warn('Gagal simpan Invoice baru ke backend - data cuma ada di tampilan ini, hilang kalau di-refresh.');
    });
  };

  const removeEntry = (id: string) => {
    setInvoiceList((prev) => prev.filter((e) => e.id !== id));
    fetch(`/api/invoices/${id}`, { method: 'DELETE' }).catch(() => {
      console.warn('Gagal hapus Invoice di backend.');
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
        const { totalInvoice } = computeInvoiceFee(e);
        acc.totalInvoice += totalInvoice;
        if (e.status === 'Sudah Terbayar') acc.terbayar += totalInvoice;
        else acc.belumTerbayar += totalInvoice;
        return acc;
      },
      { totalInvoice: 0, terbayar: 0, belumTerbayar: 0 }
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
          <span className="text-[9px] text-emerald-600 font-bold uppercase tracking-wider block">Sudah Terbayar</span>
          <span className="text-base font-mono font-bold text-emerald-700 block mt-0.5">Rp {formatRupiah(totals.terbayar)}</span>
        </div>
        <div className="bg-rose-50/50 border border-rose-100 p-3 rounded-xl">
          <span className="text-[9px] text-rose-600 font-bold uppercase tracking-wider block">Belum Terbayar</span>
          <span className="text-base font-mono font-bold text-rose-700 block mt-0.5">Rp {formatRupiah(totals.belumTerbayar)}</span>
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
        <table className="w-full text-left border-collapse min-w-[1200px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-2.5 px-2 text-center w-8">No</th>
              <th className="py-2.5 px-2">Tanggal</th>
              <th className="py-2.5 px-2">Kode Project</th>
              <th className="py-2.5 px-2">Rek Tujuan</th>
              <th className="py-2.5 px-2 text-right">Fix Cost</th>
              <th className="py-2.5 px-2 text-right">Var Cost</th>
              <th className="py-2.5 px-2 text-right">Management Fee</th>
              <th className="py-2.5 px-2 text-right">Pph23 (2%)</th>
              <th className="py-2.5 px-2 text-right">Total Invoice</th>
              <th className="py-2.5 px-2">Remark</th>
              <th className="py-2.5 px-2 text-center">Status</th>
              <th className="py-2.5 px-2 text-center w-8">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={12} className="py-8 text-center text-slate-400">Tidak ada data invoice.</td></tr>
            ) : (
              filtered.map((e, i) => {
                const { managementFee, pph23, totalInvoice } = computeInvoiceFee(e);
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
                      <input
                        type="text"
                        value={e.kodeProject}
                        onChange={(ev) => updateEntry(e.id, { kodeProject: ev.target.value })}
                        placeholder="Kode..."
                        className="w-24 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] font-bold text-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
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
                        className="w-28 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      <input
                        type="number"
                        value={e.varCost || ''}
                        onChange={(ev) => updateEntry(e.id, { varCost: parseInt(ev.target.value) || 0 })}
                        className="w-24 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] text-right font-mono focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-500">{formatRupiah(managementFee)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-500">{formatRupiah(pph23)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-800">{formatRupiah(totalInvoice)}</td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={e.remark}
                        onChange={(ev) => updateEntry(e.id, { remark: ev.target.value })}
                        placeholder="Termin..."
                        className="w-32 bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1.5 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-400"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <select
                        value={e.status}
                        onChange={(ev) => updateEntry(e.id, { status: ev.target.value as InvoiceData['status'] })}
                        className={cn(
                          "px-2 py-1 rounded-full text-[10px] font-bold border-none cursor-pointer focus:outline-none",
                          e.status === 'Sudah Terbayar' ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                        )}
                      >
                        <option value="Sudah Terbayar">Sudah Terbayar</option>
                        <option value="Belum Terbayar">Belum Terbayar</option>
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
        *Management Fee = 5% x (Fix Cost + Var Cost) &middot; Pph23 = 2% x Management Fee &middot; Total Invoice = Fix Cost + Var Cost + Management Fee - Pph23 (dihitung otomatis).
        Data di sini adalah PUSAT/MASTER - "List Invoice" di tiap Project cuma nampilin rekap dari data yang sama (read-only).
      </span>
    </div>
  );
}