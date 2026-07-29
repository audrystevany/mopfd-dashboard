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

export function InvoiceWidget({ role }: { role: Role }) {
  const { invoiceList, setInvoiceList } = useAppContext();
  
  // States for adding a manual invoice
  const [showAddForm, setShowAddForm] = useState(false);
  const [clientName, setClientName] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoiceStatus, setInvoiceStatus] = useState<'Draft' | 'Submitted' | 'Approved' | 'Paid'>('Submitted');
  const [searchQuery, setSearchQuery] = useState("");

  if (role === 'Manpower / Staff') return null;

  const canManageInvoice = role === 'Super Admin' || role === 'HR & Payroll Mgr' || role === 'C-Level / Direksi';

  // Invoice calculations
  const totalInvoiced = invoiceList.reduce((sum, inv) => sum + inv.amount, 0);
  const totalPaid = invoiceList.filter(inv => inv.status === 'Paid').reduce((sum, inv) => sum + inv.amount, 0);
  const totalSubmittedApproved = invoiceList.filter(inv => inv.status === 'Submitted' || inv.status === 'Approved').reduce((sum, inv) => sum + inv.amount, 0);
  const totalDraft = invoiceList.filter(inv => inv.status === 'Draft').reduce((sum, inv) => sum + inv.amount, 0);

  const collectionRate = totalInvoiced > 0 ? Math.round((totalPaid / totalInvoiced) * 100) : 0;

  const handleAddInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !invoiceAmount) return;

    const nextInvNum = invoiceList.length + 1;
    const invId = `INV-2026-${String(nextInvNum).padStart(3, '0')}`;

    const newInvoice = {
      id: invId,
      client: clientName,
      amount: parseInt(invoiceAmount) || 0,
      status: invoiceStatus
    };

    setInvoiceList([newInvoice, ...invoiceList]);
    setClientName("");
    setInvoiceAmount("");
    setShowAddForm(false);
  };

  const handleUpdateStatus = (invId: string, status: 'Draft' | 'Submitted' | 'Approved' | 'Paid') => {
    setInvoiceList(prev => prev.map(inv => {
      if (inv.id === invId) {
        return { ...inv, status };
      }
      return inv;
    }));
  };

  const handleDeleteInvoice = (invId: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus invoice ${invId}?`)) {
      setInvoiceList(prev => prev.filter(inv => inv.id !== invId));
    }
  };

  const filteredInvoices = invoiceList.filter(inv => 
    inv.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
    inv.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800 tracking-tight">Pusat Pelacakan Tagihan (Invoice Klien)</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Manajemen invoice penagihan jasa manpower (management fee 5% + cost) dengan tracking pelunasan tagihan klien.
          </p>
        </div>
        {canManageInvoice && (
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="text-xs bg-blue-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer self-start sm:self-auto border-0"
          >
            {showAddForm ? 'Batal' : '+ Tambah Invoice'}
          </button>
        )}
      </div>

      {/* Aggregate Financial Performance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Ter-invoice</span>
          <span className="text-lg font-mono font-bold text-slate-800 block mt-1">Rp {totalInvoiced.toLocaleString()}</span>
          <span className="text-[9px] text-slate-500 block mt-0.5">{invoiceList.length} tagihan terbit</span>
        </div>

        <div className="bg-emerald-50/50 border border-emerald-100 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider block">Pelunasan Masuk (Paid)</span>
          <span className="text-lg font-mono font-bold text-emerald-700 block mt-1">Rp {totalPaid.toLocaleString()}</span>
          <span className="text-[9px] text-emerald-600 block mt-0.5">Collection Rate: {collectionRate}%</span>
        </div>

        <div className="bg-amber-50/50 border border-amber-100 p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-amber-600 font-bold uppercase tracking-wider block">Outstanding Receivables</span>
          <span className="text-lg font-mono font-bold text-amber-700 block mt-1">Rp {totalSubmittedApproved.toLocaleString()}</span>
          <span className="text-[9px] text-amber-500 block mt-0.5">Menunggu konfirmasi klien</span>
        </div>

        <div className="bg-slate-900 text-white p-4 rounded-xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Draf Proyeksi Internal</span>
          <span className="text-lg font-mono font-bold text-slate-200 block mt-1">Rp {totalDraft.toLocaleString()}</span>
          <span className="text-[9px] text-slate-400 block mt-0.5">Belum dirilis ke penagihan</span>
        </div>
      </div>

      {/* Add New Invoice Dialog Block */}
      {showAddForm && canManageInvoice && (
        <form onSubmit={handleAddInvoice} className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-4 text-sm">
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Form Penerbitan Invoice Manual</h4>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Nama Klien / Perusahaan</label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="E.g. PT Alpha"
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Nominal Tagihan (IDR)</label>
              <input
                type="number"
                required
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
                placeholder="E.g. 150000000"
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Status Awal</label>
              <select
                value={invoiceStatus}
                onChange={(e) => setInvoiceStatus(e.target.value as any)}
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-700 cursor-pointer"
              >
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted (Kirim)</option>
                <option value="Approved">Approved (Setuju)</option>
                <option value="Paid">Paid (Lunas)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-md shadow-blue-500/10 cursor-pointer border-0"
            >
              Simpan & Rilis Invoice
            </button>
          </div>
        </form>
      )}

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cari ID invoice atau nama klien..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
          />
        </div>
        <span className="text-[10px] text-slate-400 font-mono">Live synchronization with Fee Calculator module</span>
      </div>

      {/* Invoice Grid Table */}
      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">ID Invoice</th>
              <th className="py-3 px-4">Klien / Proyek</th>
              <th className="py-3 px-4">Total Tagihan</th>
              <th className="py-3 px-4">Status Tagihan</th>
              {canManageInvoice && <th className="py-3 px-4 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  Tidak ada invoice yang ditemukan.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-700">
                    {inv.id}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-800 block">{inv.client}</span>
                    <span className="text-[9px] text-slate-400 block font-semibold">Tipe: Jasa Manpower</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-blue-600 font-bold">
                    Rp {inv.amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    {canManageInvoice ? (
                      <select
                        value={inv.status}
                        onChange={(e) => handleUpdateStatus(inv.id, e.target.value as any)}
                        className={cn(
                          "px-2.5 py-1 rounded text-[10px] font-bold border-none cursor-pointer focus:outline-none font-sans shadow-sm",
                          inv.status === 'Paid' && "bg-emerald-100 text-emerald-800",
                          inv.status === 'Approved' && "bg-blue-100 text-blue-800",
                          inv.status === 'Submitted' && "bg-amber-100 text-amber-800",
                          inv.status === 'Draft' && "bg-slate-100 text-slate-800"
                        )}
                      >
                        <option value="Draft">Draft</option>
                        <option value="Submitted">Submitted</option>
                        <option value="Approved">Approved</option>
                        <option value="Paid">Paid</option>
                      </select>
                    ) : (
                      <span className={cn(
                        "px-2.5 py-1 rounded text-[10px] font-bold inline-block",
                        inv.status === 'Paid' && "bg-emerald-100 text-emerald-800",
                        inv.status === 'Approved' && "bg-blue-100 text-blue-800",
                        inv.status === 'Submitted' && "bg-amber-100 text-amber-700",
                        inv.status === 'Draft' && "bg-slate-100 text-slate-800"
                      )}>
                        {inv.status}
                      </span>
                    )}
                  </td>
                  {canManageInvoice && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteInvoice(inv.id)}
                        className="text-rose-500 hover:text-rose-700 transition-colors p-1 bg-transparent border-0 cursor-pointer"
                        title="Hapus Invoice"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
