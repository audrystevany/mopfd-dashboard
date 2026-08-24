import React, { useMemo, useState } from 'react';
import { Search, Lock } from 'lucide-react';
import { cn } from '../lib/utils';
import { Role, InvoiceData } from '../types';
import { useAppContext } from '../store';
import { computeInvoiceFee } from '../lib/Invoicecalc';

// ============================================================================
// List Invoice (format Project) - READ ONLY. Ini cuma REKAP dari data yang
// sama persis dipakai di "Pelacakan Invoice Klien" (Finance) - satu-satunya
// tempat yang bisa nambah/ubah/hapus invoice. Di sini murni buat lihat aja,
// nggak ada tombol edit/tambah/hapus sama sekali.
// ============================================================================

const formatRupiah = (v: number) => v.toLocaleString('id-ID');

const STATUS_BADGE: Record<InvoiceData['status'], string> = {
  Draft: 'bg-slate-100 text-slate-600',
  Submitted: 'bg-amber-100 text-amber-700',
  Approved: 'bg-emerald-100 text-emerald-700',
  Revision: 'bg-rose-100 text-rose-700',
  Done: 'bg-blue-100 text-blue-700',
};

function getRealisasi(e: InvoiceData): number {
  if (e.grandTotalInvoice !== undefined && e.grandTotalInvoice !== null) return e.grandTotalInvoice;
  return computeInvoiceFee(e).totalInvoice;
}

export function ProjectInvoiceListWidget({ role }: { role: Role }) {
  const { invoiceList } = useAppContext();
  const [search, setSearch] = useState('');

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

      {/* Search */}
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

      {/* Tabel - READ ONLY, tanpa input/tombol edit sama sekali */}
      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse min-w-[1300px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-2.5 px-3 text-center w-8">No</th>
              <th className="py-2.5 px-3">Tanggal</th>
              <th className="py-2.5 px-3">Kode Project</th>
              <th className="py-2.5 px-3">Rek Tujuan</th>
              <th className="py-2.5 px-3 text-right">Subtotal Payroll</th>
              <th className="py-2.5 px-3 text-right">Management Fee</th>
              <th className="py-2.5 px-3 text-right">Grand Total / Realisasi</th>
              <th className="py-2.5 px-3 text-right">Budget</th>
              <th className="py-2.5 px-3 text-right">Selisih Budget</th>
              <th className="py-2.5 px-3">Remark</th>
              <th className="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={11} className="py-8 text-center text-slate-400">Tidak ada data invoice.</td></tr>
            ) : (
              filtered.map((e, i) => {
                const fromPayroll = e.grandTotalInvoice !== undefined && e.grandTotalInvoice !== null;
                const managementFee = fromPayroll ? (e.managementFee || 0) : computeInvoiceFee(e).managementFee;
                const grandTotal = getRealisasi(e);
                const budget = e.budget || 0;
                const selisih = budget - grandTotal;
                return (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2 px-3 text-center text-slate-400 font-mono">{i + 1}</td>
                    <td className="py-2 px-3 text-slate-600 font-mono">{e.tanggal}</td>
                    <td className="py-2 px-3 font-bold text-blue-700">{e.kodeProject || '-'}</td>
                    <td className="py-2 px-3 text-slate-600">{e.rekTujuan}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-600">{fromPayroll ? formatRupiah(e.subtotalPayroll || 0) : '-'}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">{formatRupiah(managementFee)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">{formatRupiah(grandTotal)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-600">{formatRupiah(budget)}</td>
                    <td className={cn("py-2 px-3 text-right font-mono font-bold", selisih < 0 ? "text-rose-600" : "text-emerald-600")}>
                      {selisih < 0 ? '-' : '+'}{formatRupiah(Math.abs(selisih))}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{e.remark || '-'}</td>
                    <td className="py-2 px-3 text-center">
                      <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold", STATUS_BADGE[e.status])}>
                        {e.status}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}