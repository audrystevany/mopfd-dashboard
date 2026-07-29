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

export function MandaysRecapWidget({ 
  role, 
  onNavigate,
  filterProject
}: { 
  role: Role; 
  onNavigate?: () => void; 
  filterProject?: string;
}) {
  if (role === 'Manpower / Staff') return null;
  const { manpowerList, attendanceHistory } = useAppContext();
  const [selectedProject, setSelectedProject] = useState<string | null>(
    filterProject && filterProject !== 'Semua' ? filterProject : null
  );

  // Synchronize with external filterProject prop
  React.useEffect(() => {
    if (filterProject && filterProject !== 'Semua') {
      setSelectedProject(filterProject);
    } else if (filterProject === 'Semua') {
      setSelectedProject(null);
    }
  }, [filterProject]);

  // Calculate distinct projects from manpowerList
  const projectNames = Array.from(new Set(manpowerList.map(m => m.project)));

  const projectStats = projectNames.map(proj => {
    // Unique headcount
    const headcount = manpowerList.filter(m => m.project === proj).length;
    
    // Total mandays (Hadir + Dinas Luar in attendanceHistory)
    let mandays = 0;
    attendanceHistory.forEach(day => {
      day.records.forEach(r => {
        if (r.project === proj && (r.status === 'Hadir' || r.status === 'Dinas Luar')) {
          mandays++;
        }
      });
    });

    return {
      name: proj,
      headcount,
      mandays,
      compliance: '100%' // Static for now, can be computed if insurance data is added
    };
  });

  const totalHeadcount = projectStats.reduce((sum, p) => sum + p.headcount, 0);
  const totalMandays = projectStats.reduce((sum, p) => sum + p.mandays, 0);

  if (selectedProject) {
    const projectManpower = manpowerList.filter(m => m.project === selectedProject);
    
    const manpowerStats = projectManpower.map(m => {
      let mandays = 0;
      attendanceHistory.forEach(day => {
        const record = day.records.find(r => r.id === m.id);
        if (record && (record.status === 'Hadir' || record.status === 'Dinas Luar')) {
          mandays++;
        }
      });
      return {
        ...m,
        mandays
      };
    }).sort((a, b) => b.mandays - a.mandays);

    return (
      <Card className="col-span-1 md:col-span-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
          <div>
            {!filterProject && (
              <button 
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                Kembali ke Rekapitulasi
              </button>
            )}
            <CardTitle className="mb-0">Detail Mandays - {selectedProject}</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Mandays per Manpower</span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <tr className="border-b border-slate-100">
                <th className="px-4 py-3">Nama Karyawan</th>
                <th className="px-4 py-3">ID Karyawan</th>
                <th className="px-4 py-3">Posisi</th>
                <th className="px-4 py-3 text-center">Total Mandays</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {manpowerStats.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400">Tidak ada data karyawan.</td>
                </tr>
              ) : (
                manpowerStats.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 text-slate-800 font-bold">{m.name}</td>
                    <td className="px-4 py-3 text-slate-500 font-mono">{m.id}</td>
                    <td className="px-4 py-3 text-slate-500">{m.role}</td>
                    <td className="px-4 py-3 text-center font-bold text-blue-600">{m.mandays.toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }

  return (
    <Card className="col-span-1 md:col-span-2">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
        <div>
          <CardTitle className="mb-0 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-500" />
            Rekapitulasi Mandays & Manpower
          </CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Berdasarkan Data Absensi Aktual</span>
        </div>
        {onNavigate && (
          <button 
            type="button"
            onClick={onNavigate}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer bg-transparent border-0"
          >
            Detail &rarr;
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Total Headcount</p>
          <h3 className="text-xl font-bold text-slate-900">{totalHeadcount.toLocaleString()}</h3>
        </div>
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Total Mandays</p>
          <h3 className="text-xl font-bold text-blue-600">{totalMandays.toLocaleString()}</h3>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            <tr className="border-b border-slate-100">
              <th className="px-4 py-3">Proyek / Site</th>
              <th className="px-4 py-3 text-center">Headcount</th>
              <th className="px-4 py-3 text-center">Total Mandays</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {projectStats.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-slate-400">Belum ada data manpower.</td>
              </tr>
            ) : (
              projectStats.map((proj) => (
                <tr key={proj.name} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 text-slate-800 font-bold">{proj.name}</td>
                  <td className="px-4 py-3 text-center font-bold text-slate-700">{proj.headcount}</td>
                  <td className="px-4 py-3 text-center font-bold text-blue-600">{proj.mandays.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setSelectedProject(proj.name)}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                    >
                      Lihat Detail
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
