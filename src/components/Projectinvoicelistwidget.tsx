import React, { useMemo, useState } from 'react';
import { Search, Lock } from 'lucide-react';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { useAppContext } from '../store';
import { computeInvoiceFee } from '../lib/Invoicecalc';

// ============================================================================
// List Invoice (format Project) - READ ONLY. Ini cuma REKAP dari data yang
// sama persis dipakai di "Pelacakan Invoice Klien" (Finance) - satu-satunya
// tempat yang bisa nambah/ubah/hapus invoice. Di sini murni buat lihat aja,
// nggak ada tombol edit/tambah/hapus sama sekali.
// ============================================================================

const formatRupiah = (v: number) => v.toLocaleString('id-ID');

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
      {/* Catatan read-only */}
      <div className="flex items-center gap-2 bg-amber-50 border border-amber-100 text-amber-700 text-[11px] font-medium rounded-lg px-3 py-2">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        Ini rekap read-only. Untuk nambah/ubah/hapus invoice, buka <span className="font-bold">Modul Finansial &rarr; Finance Project &rarr; Invoice (Pelacakan Invoice Klien)</span>.
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-50 border border-slate-200/60 p-3 rounded-xl">
          <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Total Invoice</span>
          <span className="text-base font-mono font-bold text-slate-800 block mt-0.5">Rp {formatRupiah(totals.totalInvoice)}</span>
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
        <table className="w-full text-left border-collapse min-w-[1100px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-2.5 px-3 text-center w-8">No</th>
              <th className="py-2.5 px-3">Tanggal</th>
              <th className="py-2.5 px-3">Kode Project</th>
              <th className="py-2.5 px-3">Rek Tujuan</th>
              <th className="py-2.5 px-3 text-right">Fix Cost</th>
              <th className="py-2.5 px-3 text-right">Var Cost</th>
              <th className="py-2.5 px-3 text-right">Management Fee</th>
              <th className="py-2.5 px-3 text-right">Pph23 (2%)</th>
              <th className="py-2.5 px-3 text-right">Total Invoice</th>
              <th className="py-2.5 px-3">Remark</th>
              <th className="py-2.5 px-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={11} className="py-8 text-center text-slate-400">Tidak ada data invoice.</td></tr>
            ) : (
              filtered.map((e, i) => {
                const { managementFee, pph23, totalInvoice } = computeInvoiceFee(e);
                return (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-2 px-3 text-center text-slate-400 font-mono">{i + 1}</td>
                    <td className="py-2 px-3 text-slate-600 font-mono">{e.tanggal}</td>
                    <td className="py-2 px-3 font-bold text-blue-700">{e.kodeProject || '-'}</td>
                    <td className="py-2 px-3 text-slate-600">{e.rekTujuan}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700">{formatRupiah(e.fixCost)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700">{formatRupiah(e.varCost)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">{formatRupiah(managementFee)}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">{formatRupiah(pph23)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">{formatRupiah(totalInvoice)}</td>
                    <td className="py-2 px-3 text-slate-600">{e.remark || '-'}</td>
                    <td className="py-2 px-3 text-center">
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold",
                        e.status === 'Sudah Terbayar' ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                      )}>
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
      <span className="text-[9px] text-slate-400 font-medium block">
        *Management Fee = 5% x (Fix Cost + Var Cost) &middot; Pph23 = 2% x Management Fee &middot; Total Invoice = Fix Cost + Var Cost + Management Fee - Pph23
      </span>
    </div>
  );
}