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

export function SummaryCards({ role, onNavigate, onNavigateMandays }: { role: Role; onNavigate?: () => void; onNavigateMandays?: () => void }) {
  const { manpowerList, employees, attendanceHistory, invoiceList } = useAppContext();
  
  if (role === 'Manpower / Staff') return null;

  // Total Manpower dihitung dari Database Karyawan (Employee) - bukan dari
  // Manpower/Basis Data Payroll, biar keitung meskipun belum sempat di-assign gaji.
  const totalManpower = employees.length;
  let activeMandays = 0;
  attendanceHistory.forEach(day => {
    day.records.forEach(r => {
      if (r.status === 'Hadir' || r.status === 'Dinas Luar') {
        activeMandays++;
      }
    });
  });

  // Total Management Fee SELURUH PROYEK - dijumlahkan dari semua invoice yang
  // ada (tiap invoice nyimpen management fee-nya sendiri saat di-generate).
  // Jadi begitu ada invoice baru dibuat di proyek manapun, angka di sini ikut
  // nambah otomatis.
  const totalManagementFee = invoiceList.reduce((sum, inv) => sum + (inv.managementFee || 0), 0);
  const jumlahProyekBerinvoice = new Set(
    invoiceList.filter((inv) => (inv.managementFee || 0) > 0).map((inv) => inv.kodeProject)
  ).size;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <Card 
      onClick={onNavigate}
      className="p-4 rounded-xl cursor-pointer transition-all hover:shadow-md hover:border-blue-300 active:scale-[0.98] active:bg-slate-100">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Total Manpower</p>
        <h2 className="text-2xl font-bold text-slate-900">{totalManpower.toLocaleString()}</h2>
        <p className="text-[11px] text-emerald-600 font-medium mt-1">Sesuai Base Data</p>
      </Card>
      
      <Card 
      onClick={onNavigateMandays}
      className="p-4 rounded-xl cursor-pointer transition-all hover:shadow-md hover:border-blue-300 active:scale-[0.98] active:bg-slate-100">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Active Mandays</p>
        <h2 className="text-2xl font-bold text-slate-900">{activeMandays.toLocaleString()}</h2>
        <p className="text-[11px] text-slate-500 font-medium mt-1">Berdasarkan Histori Absensi</p>
      </Card>
      
      <Card className="p-4 rounded-xl border-l-4 border-l-blue-500">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Project Management Fee</p>
        <h2 className="text-2xl font-bold text-blue-600">Rp {totalManagementFee.toLocaleString('id-ID')}</h2>
        <p className="text-[11px] text-slate-400 font-medium mt-1">
          {jumlahProyekBerinvoice > 0
            ? `Total dari ${jumlahProyekBerinvoice} proyek · seluruh invoice`
            : 'Belum ada invoice dengan management fee'}
        </p>
      </Card>
    </div>
  );
}

type DailyAttendance = {
  date: string;
  records: Manpower[];
};