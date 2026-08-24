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
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';

export function KpiLeaderboardWidget({ 
  role, 
  onNavigate,
  filterProject
}: { 
  role: Role; 
  onNavigate?: () => void; 
  filterProject?: string;
}) {
  const { kpiList, setKpiList, manpowerList, projectHistory } = useAppContext();
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedManpowerId, setSelectedManpowerId] = useState("");
  const [score, setScore] = useState<number | "">("");
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const canAddKpi = role === 'Super Admin' || role === 'HR & Payroll Mgr';

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleAddKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManpowerId || score === "") return;
    
    const manpower = manpowerList.find(m => m.id === selectedManpowerId);
    if (!manpower) return;

    const existingKpiIdx = kpiList.findIndex(k => k.id === selectedManpowerId);
    
    let newTrend: 'up' | 'down' | 'flat' = 'flat';
    if (existingKpiIdx >= 0) {
      const oldScore = kpiList[existingKpiIdx].score;
      if (Number(score) > oldScore) newTrend = 'up';
      else if (Number(score) < oldScore) newTrend = 'down';
    }

    if (existingKpiIdx >= 0) {
      const newList = [...kpiList];
      newList[existingKpiIdx] = { ...newList[existingKpiIdx], score: Number(score), trend: newTrend };
      setKpiList(newList.sort((a, b) => b.score - a.score));
      api.put(`/api/kpi/${manpower.id}`, { score: Number(score), trend: newTrend }).catch(() => console.warn('Gagal update KPI ke backend.'));
    } else {
      setKpiList([...kpiList, { id: manpower.id, name: manpower.name, score: Number(score), trend: newTrend }].sort((a, b) => b.score - a.score));
      api.post('/api/kpi', { kpiId: manpower.id, name: manpower.name, score: Number(score), trend: newTrend }).catch(() => console.warn('Gagal simpan KPI baru ke backend.'));
    }
    
    setShowAddForm(false);
    setSelectedManpowerId("");
    setScore("");
    triggerNotification(`Data KPI ${manpower.name} berhasil ditambahkan!`);
  };

  // Karyawan dianggap "aktif" di suatu proyek kalau ada entri Riwayat
  // Penempatan yang masih aktif buat kombinasi orang+proyek itu (fallback ke
  // true kalau belum ada histori sama sekali - data lama). Nyegah nama
  // karyawan yang udah dipindah dari proyek itu masih nongol di sini.
  const isActiveInProject = (manpowerId: string, project: string): boolean => {
    const entries = projectHistory.filter((p) => p.manpowerId === manpowerId && p.project === project);
    if (entries.length === 0) return true;
    return entries.some((e) => e.isActive);
  };

  const topPerformers = [...kpiList]
    .filter(k => {
      if (!filterProject || filterProject === 'Semua') return true;
      const manpower = manpowerList.find(m => m.id === k.id);
      return manpower?.project === filterProject && isActiveInProject(k.id, filterProject);
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const selectableManpower = manpowerList.filter(m => {
    if (!filterProject || filterProject === 'Semua') return true;
    return m.project === filterProject && isActiveInProject(m.id, filterProject);
  });

  return (
    <Card>
      {notification && (
        <div className={`fixed top-4 right-4 z-50 p-3 rounded shadow-lg text-sm font-bold ${notification.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}>
          {notification.text}
        </div>
      )}
      <div className="flex items-center justify-between mb-4">
        <div>
          <CardTitle className="mb-0 flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-500" />
            KPI Manpower
          </CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Top 5 Performer</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onNavigate && (
            <button 
              type="button"
              onClick={onNavigate}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors mr-2 cursor-pointer bg-transparent border-0"
            >
              Detail &rarr;
            </button>
          )}
          {canAddKpi && (
            <button 
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="text-[10px] bg-blue-600 text-white px-2 py-1 rounded font-bold hover:bg-blue-700 transition-colors cursor-pointer"
            >
              {showAddForm ? 'Batal' : '+ Add KPI Data'}
            </button>
          )}
        </div>
      </div>

      {showAddForm && canAddKpi && (
        <form onSubmit={handleAddKpi} className="mb-4 bg-slate-50 p-3 rounded-lg border border-slate-100 text-sm space-y-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Manpower</label>
            <select 
              required
              value={selectedManpowerId}
              onChange={(e) => setSelectedManpowerId(e.target.value)}
              className="w-full bg-white border border-slate-200 text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
            >
              <option value="">-- Pilih Karyawan --</option>
              {selectableManpower.map(m => (
                <option key={m.id} value={m.id}>{m.name} ({m.project})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Score (0-100)</label>
            <input 
              type="number"
              min="0"
              max="100"
              required
              value={score}
              onChange={(e) => setScore(e.target.value ? Number(e.target.value) : "")}
              className="w-full bg-white border border-slate-200 text-xs rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
              placeholder="Masukkan nilai"
            />
          </div>
          <button 
            type="submit"
            className="w-full bg-slate-900 text-white text-xs font-bold py-1.5 rounded hover:bg-slate-800 transition-colors"
          >
            Simpan KPI
          </button>
        </form>
      )}

      <div className="space-y-4 mt-2">
        {topPerformers.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-4">Belum ada data KPI.</div>
        ) : (
          topPerformers.map((user, idx) => (
            <div key={user.id} className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <span className="text-slate-400 font-mono text-sm">{idx + 1}</span>
                <span className="font-medium text-slate-700">{user.name}</span>
              </div>
              <div className="flex items-center space-x-3">
                <span className="font-semibold text-slate-900">{user.score}</span>
                {user.trend === 'up' && <TrendingUp className="w-4 h-4 text-emerald-500" />}
                {user.trend === 'down' && <TrendingDown className="w-4 h-4 text-rose-500" />}
                {user.trend === 'flat' && <Minus className="w-4 h-4 text-slate-400" />}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}