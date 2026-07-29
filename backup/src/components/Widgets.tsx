import React, { useState } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { 
  Users, CalendarDays, Briefcase, TrendingUp, TrendingDown, Minus, 
  CheckCircle2, AlertCircle, XCircle, FileText, Activity, ShieldCheck,
  Search, Download, Upload, FileSpreadsheet, Plus, Trash2, Filter,
  ArrowLeft, Calendar, UserPlus, Info, Award, AlertTriangle, BarChart3
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { 
  mockAbsensi, mockInsurance, mockInvoices, mockKpi, 
  mockRecruitment, mockSalary, mockManpower
} from '../data';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';

const COLORS = ['#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6'];
const STATUS_COLORS = {
  'Hadir': '#10b981',
  'Cuti': '#f59e0b',
  'Dinas Luar': '#3b82f6',
  'Sakit/Izin': '#ef4444',
  'Aktif': '#10b981',
  'Masa Tenggang': '#f59e0b',
  'Tidak Aktif': '#ef4444'
};

export function SummaryCards({ role }: { role: Role }) {
  const { manpowerList, attendanceHistory } = useAppContext();
  
  if (role === 'Manpower / Staff') return null;

  const totalManpower = manpowerList.length;
  let activeMandays = 0;
  attendanceHistory.forEach(day => {
    day.records.forEach(r => {
      if (r.status === 'Hadir' || r.status === 'Dinas Luar') {
        activeMandays++;
      }
    });
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <Card className="p-4 rounded-xl">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Total Manpower</p>
        <h2 className="text-2xl font-bold text-slate-900">{totalManpower.toLocaleString()}</h2>
        <p className="text-[11px] text-emerald-600 font-medium mt-1">Sesuai Base Data</p>
      </Card>
      
      <Card className="p-4 rounded-xl">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Active Mandays</p>
        <h2 className="text-2xl font-bold text-slate-900">{activeMandays.toLocaleString()}</h2>
        <p className="text-[11px] text-slate-500 font-medium mt-1">Berdasarkan Histori Absensi</p>
      </Card>
      
      <Card className="p-4 rounded-xl border-l-4 border-l-blue-500">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Project Management Fee</p>
        <h2 className="text-2xl font-bold text-blue-600">$124,500</h2>
        <p className="text-[11px] text-slate-400 font-medium mt-1">Fixed 5.0% Calculation</p>
      </Card>
    </div>
  );
}

type DailyAttendance = {
  date: string;
  records: Manpower[];
};

export function AttendanceWidget({ role, detailed = false }: { role: Role; detailed?: boolean }) {
  const { manpowerList, attendanceHistory: history, setAttendanceHistory: setHistory } = useAppContext();
  const todayStr = new Date().toISOString().split('T')[0];
  
  React.useEffect(() => {
    if (history.length === 0) {
      setHistory([{
        date: todayStr,
        records: JSON.parse(JSON.stringify(manpowerList))
      }]);
    }
  }, [history.length, manpowerList, setHistory, todayStr]);
  
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [generateDate, setGenerateDate] = useState(todayStr);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const currentData = selectedDate ? history.find(h => h.date === selectedDate) : (history.length > 0 ? history[0] : null);
  const currentRecords = (currentData?.records || []).filter(m => selectedProject ? m.project === selectedProject : true);

  const absensiCounts = {
    'Hadir': 0, 'Cuti': 0, 'Dinas Luar': 0, 'Sakit/Izin': 0
  };
  currentRecords.forEach(m => {
    if (absensiCounts[m.status as keyof typeof absensiCounts] !== undefined) {
      absensiCounts[m.status as keyof typeof absensiCounts]++;
    }
  });

  const handleStatusChange = (id: string, nextStatus: 'Hadir' | 'Cuti' | 'Dinas Luar' | 'Sakit/Izin') => {
    if (!selectedDate) return;
    setHistory(prev => prev.map(h => {
      if (h.date === selectedDate) {
        return {
          ...h,
          records: h.records.map(m => m.id === id ? { ...m, status: nextStatus } : m)
        };
      }
      return h;
    }));
    triggerNotification(`Status berhasil diubah menjadi ${nextStatus}`);
  };

  const handleGenerateDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!generateDate || !selectedProject) return;
    
    const existingDateIdx = history.findIndex(h => h.date === generateDate);
    const newProjectRecords = manpowerList
      .filter(m => m.project === selectedProject)
      .map(m => ({ ...m, status: 'Hadir' as const, overtimeHours: 0 }));
      
    if (existingDateIdx >= 0) {
      if (history[existingDateIdx].records.some(r => r.project === selectedProject)) {
        triggerNotification(`Absensi untuk tanggal ${generateDate} sudah ada!`, "error");
        return;
      }
      setHistory(prev => {
        const newHistory = [...prev];
        newHistory[existingDateIdx] = {
          ...newHistory[existingDateIdx],
          records: [...newHistory[existingDateIdx].records, ...newProjectRecords]
        };
        return newHistory;
      });
    } else {
      setHistory(prev => [{ date: generateDate, records: newProjectRecords }, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
    }
    
    triggerNotification(`Absensi tanggal ${generateDate} berhasil di-generate!`);
    setGenerateDate("");
  };

  // Compute for chart
  const total = currentRecords.length;
  const chartData = Object.entries(absensiCounts).map(([status, count]) => ({
    status,
    count
  }));

  // Filtering for details view
  const filteredList = currentRecords.filter(m => {
    const matchesSearch = 
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.project.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = statusFilter === "Semua" || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const availableProjects = Array.from(new Set(manpowerList.map(m => m.project)));

  if (!detailed) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="mb-0">Monitoring Kegiatan & Absensi</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Update: {currentData ? new Date(currentData.date).toLocaleDateString('id-ID') : 'N/A'}</span>
          </div>
          <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">Summary</span>
        </div>
        <div className="h-64 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="count"
                nameKey="status"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status as keyof typeof STATUS_COLORS] || COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip formatter={(value) => `${value} orang`} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-4 mt-4">
          {chartData.map(item => (
            <div key={item.status} className="flex justify-between text-sm">
              <span className="flex items-center">
                <span 
                  className="w-3 h-3 rounded-full mr-2" 
                  style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }} 
                />
                {item.status}
              </span>
              <span className="font-semibold">{item.count}</span>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  // Detailed Module view rendering
  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className={cn(
          "fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border text-xs font-bold flex items-center space-x-2 animate-bounce transition-all",
          notification.type === 'success' 
            ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
            : "bg-rose-50 border-rose-200 text-rose-800"
        )}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
          <span>{notification.text}</span>
        </div>
      )}

      {selectedProject === null ? (
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="mb-0">Manajemen Absensi Proyek</CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Pilih Proyek Untuk Mengelola Absensi</span>
            </div>
          </div>
          
          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Proyek</th>
                  <th className="py-3 px-4 text-center">Total Karyawan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {availableProjects.map(p => {
                  const count = manpowerList.filter(m => m.project === p).length;
                  return (
                    <tr key={p} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{p}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{count} org</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedProject(p)}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Lihat Absensi Harian
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : selectedDate === null ? (
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <button 
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
              >
                <ArrowLeft className="w-3 h-3" />
                Kembali ke Daftar Proyek
              </button>
              <CardTitle className="mb-0">Absensi Harian - {selectedProject}</CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Pilih Tanggal Untuk Mengelola Kehadiran</span>
            </div>
            
            <form onSubmit={handleGenerateDate} className="flex gap-2">
              <input 
                type="date" 
                required
                value={generateDate}
                onChange={e => setGenerateDate(e.target.value)}
                className="bg-white border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
              />
              <button 
                type="submit"
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate Absensi
              </button>
            </form>
          </div>
          
          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4 text-center">Total Karyawan</th>
                  <th className="py-3 px-4 text-center text-emerald-600">Hadir</th>
                  <th className="py-3 px-4 text-center text-amber-600">Cuti</th>
                  <th className="py-3 px-4 text-center text-rose-600">Tidak Hadir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {history.length === 0 || !history.some(h => h.records.some(r => r.project === selectedProject)) ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">Belum ada data absensi untuk proyek ini. Silahkan generate terlebih dahulu.</td>
                  </tr>
                ) : (
                  history.map(h => {
                    const projectRecords = h.records.filter(r => r.project === selectedProject);
                    if (projectRecords.length === 0) return null;
                    const hadirCount = projectRecords.filter(r => r.status === 'Hadir').length;
                    const cutiCount = projectRecords.filter(r => r.status === 'Cuti').length;
                    const tidakHadirCount = projectRecords.length - hadirCount - cutiCount;
                    
                    return (
                      <tr key={h.date} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-800">
                          {new Date(h.date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-700">{projectRecords.length}</td>
                        <td className="py-3 px-4 text-center font-bold text-emerald-600">{hadirCount}</td>
                        <td className="py-3 px-4 text-center font-bold text-amber-600">{cutiCount}</td>
                        <td className="py-3 px-4 text-center font-bold text-rose-600">{tidakHadirCount}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setSelectedDate(h.date)}
                            className="px-3 py-1.5 bg-blue-600 text-white rounded text-[10px] font-bold hover:bg-blue-700 transition-colors"
                          >
                            Kelola Absensi
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1 h-fit">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <button 
                  onClick={() => setSelectedDate(null)}
                  className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Kembali ke Daftar Tanggal
                </button>
                <CardTitle className="mb-0">Summary Absensi</CardTitle>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{new Date(selectedDate).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </div>
            </div>

            <div className="h-48 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={5}
                    dataKey="count"
                    nameKey="status"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status as keyof typeof STATUS_COLORS] || COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip formatter={(value) => `${value} orang`} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3 mt-4 border-t border-slate-100 pt-4">
              {chartData.map(item => {
                const pct = total > 0 ? Math.round(((item.count as number) / total) * 100) : 0;
                return (
                  <div key={item.status} className="flex items-center justify-between">
                    <div className="flex items-center">
                      <span 
                        className="w-3 h-3 rounded-full mr-2" 
                        style={{ backgroundColor: STATUS_COLORS[item.status as keyof typeof STATUS_COLORS] || '#ccc' }} 
                      />
                      <span className="text-xs font-semibold text-slate-700">{item.status}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-900">{item.count} org</span>
                      <span className="text-[10px] text-slate-400 font-mono ml-2">({pct}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
              <div>
                <CardTitle className="mb-0">Detail Absensi Manpower</CardTitle>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Live Update Data - {selectedProject}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4">
              <div className="relative w-full sm:max-w-xs">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama, ID, jabatan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center space-x-1.5 w-full sm:w-auto">
                <Filter className="w-3.5 h-3.5 text-slate-400 hidden xs:block" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Hadir">Hadir</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Dinas Luar">Dinas Luar</option>
                  <option value="Sakit/Izin">Sakit/Izin</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Nama Manpower</th>
                    <th className="py-3 px-4">Role & Proyek</th>
                    <th className="py-3 px-4 text-center">Status Absensi</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-medium divide-y divide-slate-100">
                  {filteredList.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400 font-medium">
                        Tidak ada data manpower yang cocok dengan pencarian Anda.
                      </td>
                    </tr>
                  ) : (
                    filteredList.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">
                          {m.id}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-800 block">{m.name}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-slate-700 block">{m.role}</span>
                          <span className="text-[9px] text-slate-400 block font-semibold">{m.project}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <select
                            value={m.status}
                            onChange={(e) => handleStatusChange(m.id, e.target.value as any)}
                            className={cn(
                              "px-2.5 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 font-sans cursor-pointer outline-none shadow-sm",
                              m.status === 'Hadir' && "bg-emerald-100 text-emerald-800",
                              m.status === 'Cuti' && "bg-amber-100 text-amber-800",
                              m.status === 'Dinas Luar' && "bg-blue-100 text-blue-800",
                              m.status === 'Sakit/Izin' && "bg-rose-100 text-rose-800"
                            )}
                          >
                            <option value="Hadir">Hadir</option>
                            <option value="Cuti">Cuti</option>
                            <option value="Dinas Luar">Dinas Luar</option>
                            <option value="Sakit/Izin">Sakit/Izin</option>
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            
            <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
              <span>Menampilkan {filteredList.length} dari {currentRecords.length} manpower</span>
              <span>Live Sync Active</span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export function KpiLeaderboardWidget({ 
  role, 
  onNavigate,
  filterProject
}: { 
  role: Role; 
  onNavigate?: () => void; 
  filterProject?: string;
}) {
  const { kpiList, setKpiList, manpowerList } = useAppContext();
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
    } else {
      setKpiList([...kpiList, { id: manpower.id, name: manpower.name, score: Number(score), trend: newTrend }].sort((a, b) => b.score - a.score));
    }
    
    setShowAddForm(false);
    setSelectedManpowerId("");
    setScore("");
    triggerNotification(`Data KPI ${manpower.name} berhasil ditambahkan!`);
  };

  const topPerformers = [...kpiList]
    .filter(k => {
      if (!filterProject || filterProject === 'Semua') return true;
      const manpower = manpowerList.find(m => m.id === k.id);
      return manpower?.project === filterProject;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const selectableManpower = manpowerList.filter(m => {
    if (!filterProject || filterProject === 'Semua') return true;
    return m.project === filterProject;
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

export function SalaryWidget({ role }: { role: Role }) {
  if (role === 'Project Manager' || role === 'Manpower / Staff') return null;
  
  return (
    <Card className="col-span-1 md:col-span-2 flex flex-col">
      <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-4">
        <div>
          <CardTitle className="mb-0">Financial Projections & Costing</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Budget vs Actual</span>
        </div>
        <select className="text-xs border-none bg-slate-100 rounded p-1 font-medium text-slate-700">
          <option>Last 6 Months</option>
        </select>
      </div>
      <div className="flex-1 min-h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={mockSalary}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace'}} />
            <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace'}} />
            <RechartsTooltip 
              contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
            />
            <Line type="monotone" dataKey="budget" name="Budget" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" />
            <Line type="monotone" dataKey="actual" name="Actual Cost" stroke="#3b82f6" strokeWidth={3} dot={{r: 4, fill: '#3b82f6'}} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function FeeCalculatorWidget({ role }: { role: Role }) {
  if (role === 'Manpower / Staff') return null;
  
  const [cost, setCost] = useState<string>("100000000");
  const numCost = parseInt(cost) || 0;
  const fee = numCost * 0.05;
  const total = numCost + fee;

  return (
    <Card>
      <div className="mb-4">
        <CardTitle className="mb-0">Finansial Proyek & Mgt Fee</CardTitle>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Fee Calculation</span>
      </div>
      <div className="space-y-4 mt-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Total Cost Proyek (IDR)</label>
          <input 
            type="number" 
            value={cost} 
            onChange={(e) => setCost(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
          />
        </div>
        
        <div className="bg-slate-50 rounded-lg p-4 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">Total Cost</span>
            <span className="font-mono font-medium">Rp {numCost.toLocaleString()}</span>
          </div>
          <div className="flex justify-between text-sm text-blue-600 font-medium">
            <span>Management Fee (5%)</span>
            <span className="font-mono">Rp {fee.toLocaleString()}</span>
          </div>
          <div className="pt-3 border-t border-slate-200 flex justify-between font-semibold">
            <span>Total Tagihan</span>
            <span className="font-mono text-lg text-slate-900">Rp {total.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function InsuranceWidget({ role }: { role: Role }) {
  if (role === 'Project Manager') return null;

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div>
          <CardTitle className="mb-0">Status Asuransi Jiwa & BPJS</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Compliance Check</span>
        </div>
        <ShieldCheck className="w-5 h-5 text-slate-400" />
      </div>
      <div className="space-y-4">
        {mockInsurance.map((item) => (
          <div key={item.status} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50">
            <div className="flex items-center space-x-3">
              {item.status === 'Aktif' && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
              {item.status === 'Masa Tenggang' && <AlertCircle className="w-5 h-5 text-amber-500" />}
              {item.status === 'Tidak Aktif' && <XCircle className="w-5 h-5 text-rose-500" />}
              <span className="font-medium text-sm text-slate-700">{item.status}</span>
            </div>
            <span className="font-bold text-slate-900">{item.count}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function InvoiceWidget({ role }: { role: Role }) {
  if (role === 'Manpower / Staff') return null;

  return (
    <Card className="col-span-1 md:col-span-2">
      <div className="flex items-center justify-between mb-4">
        <CardTitle className="mb-0">Pelacakan Tagihan (Invoice)</CardTitle>
        <FileText className="w-5 h-5 text-slate-400" />
      </div>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase">
            <tr className="border-b border-slate-100">
              <th className="px-4 py-2">ID Invoice</th>
              <th className="px-4 py-2">Klien / Proyek</th>
              <th className="px-4 py-2">Total Tagihan</th>
              <th className="px-4 py-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium">
            {mockInvoices.map((inv) => (
              <tr key={inv.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors last:border-0">
                <td className="px-4 py-3 font-mono text-slate-700">{inv.id}</td>
                <td className="px-4 py-3 font-semibold">{inv.client}</td>
                <td className="px-4 py-3 font-mono text-blue-600">Rp {inv.amount.toLocaleString()}</td>
                <td className="px-4 py-3 text-right">
                  <span className={cn(
                    "px-2 py-1 rounded text-[9px] font-bold uppercase",
                    inv.status === 'Paid' ? "bg-emerald-100 text-emerald-700" :
                    inv.status === 'Approved' ? "bg-blue-100 text-blue-700" :
                    inv.status === 'Submitted' ? "bg-amber-100 text-amber-700" :
                    "bg-slate-100 text-slate-700"
                  )}>
                    {inv.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function OrgChartWidget({ role }: { role: Role }) {
  if (role === 'Manpower / Staff') return null;

  const data = [
    { level: 'C-Level', count: 5 },
    { level: 'VP & Directors', count: 12 },
    { level: 'Managers', count: 45 },
    { level: 'Supervisors', count: 120 },
    { level: 'Staff / Field', count: 1063 },
  ];

  return (
    <Card>
      <div className="mb-4">
        <CardTitle className="mb-0">Struktur & Level Jabatan</CardTitle>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Organization Chart</span>
      </div>
      <div className="space-y-3 mt-4">
        {data.map((item, idx) => (
          <div key={item.level} className="flex items-center">
            <div className="w-24 text-sm text-slate-600 font-medium truncate">{item.level}</div>
            <div className="flex-1 ml-4 relative h-6 bg-slate-100 rounded-sm overflow-hidden">
              <div 
                className="absolute top-0 left-0 h-full bg-slate-300"
                style={{ width: `${Math.max((item.count / 1063) * 100, 2)}%`, backgroundColor: COLORS[idx % COLORS.length] }}
              />
            </div>
            <div className="w-12 text-right text-sm font-semibold text-slate-900 ml-4">{item.count}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

interface ProjectRecruitment {
  id: string;
  project: string;
  role: string;
  target: number;
  fulfilled: number;
  status: 'Open' | 'Completed' | 'Delayed';
  priority: 'High' | 'Medium' | 'Low';
  requestedDate: string;
}

const DEFAULT_PROJECT_RECRUITMENT: ProjectRecruitment[] = [
  {
    id: 'REQ-001',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    target: 25,
    fulfilled: 22,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-01'
  },
  {
    id: 'REQ-002',
    project: 'Project Site Alpha',
    role: 'Supervisor',
    target: 5,
    fulfilled: 4,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-05'
  },
  {
    id: 'REQ-003',
    project: 'Project Site Alpha',
    role: 'Safety Officer',
    target: 3,
    fulfilled: 3,
    status: 'Completed',
    priority: 'High',
    requestedDate: '2026-06-10'
  },
  {
    id: 'REQ-004',
    project: 'Project Site Beta',
    role: 'Teknisi Lapangan',
    target: 20,
    fulfilled: 18,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-03'
  },
  {
    id: 'REQ-005',
    project: 'Project Site Beta',
    role: 'Admin Proyek',
    target: 3,
    fulfilled: 3,
    status: 'Completed',
    priority: 'Low',
    requestedDate: '2026-06-08'
  },
  {
    id: 'REQ-006',
    project: 'Project Site Beta',
    role: 'Supervisor',
    target: 4,
    fulfilled: 2,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-12'
  },
  {
    id: 'REQ-007',
    project: 'Project Site Delta',
    role: 'Teknisi Lapangan',
    target: 15,
    fulfilled: 5,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-20'
  },
  {
    id: 'REQ-008',
    project: 'Project Site Delta',
    role: 'Safety Officer',
    target: 2,
    fulfilled: 1,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-22'
  },
  {
    id: 'REQ-009',
    project: 'HQ Operations',
    role: 'Admin Proyek',
    target: 2,
    fulfilled: 1,
    status: 'Open',
    priority: 'Low',
    requestedDate: '2026-06-25'
  }
];

export function RecruitmentWidget({ 
  role, 
  detailed = false, 
  onNavigate,
  filterProject
}: { 
  role: Role; 
  detailed?: boolean; 
  onNavigate?: () => void;
  filterProject?: string;
}) {
  if (role === 'Manpower / Staff') return null;

  const { manpowerList, setManpowerList } = useAppContext();

  // Local storage setup to make recruitment state persistent
  const [recruitmentList, setRecruitmentList] = useState<ProjectRecruitment[]>(() => {
    const saved = localStorage.getItem('hr_manpower_project_recruitment_v1');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Fallback
      }
    }
    return DEFAULT_PROJECT_RECRUITMENT;
  });

  // Save to localStorage when changed
  React.useEffect(() => {
    localStorage.setItem('hr_manpower_project_recruitment_v1', JSON.stringify(recruitmentList));
  }, [recruitmentList]);

  // UI state for search and filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState(filterProject || 'Semua');
  const [selectedPriority, setSelectedPriority] = useState('Semua');
  const [activeTab, setActiveTab] = useState<'daftar' | 'permintaan'>('daftar');

  // Synchronize with external filterProject prop
  React.useEffect(() => {
    if (filterProject) {
      setSelectedProject(filterProject);
      if (filterProject !== 'Semua') {
        setNewProject(filterProject);
      }
    }
  }, [filterProject]);

  // Form state for new request
  const [newProject, setNewProject] = useState('Project Site Alpha');
  const [newRole, setNewRole] = useState('Teknisi Lapangan');
  const [newTarget, setNewTarget] = useState(5);
  const [newPriority, setNewPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [customProject, setCustomProject] = useState('');
  const [customRole, setCustomRole] = useState('');

  // Dialog state for Hiring Candidate
  const [hiringReq, setHiringReq] = useState<ProjectRecruitment | null>(null);
  const [candidateName, setCandidateName] = useState('');
  const [candidateSalary, setCandidateSalary] = useState(4500000);
  const [candidateAllowance, setCandidateAllowance] = useState(500000);

  // Notification state
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  // Pre-defined values for selects
  const availableProjects = ['Project Site Alpha', 'Project Site Beta', 'Project Site Delta', 'HQ Operations', 'Kustom...'];
  const availableRoles = ['Teknisi Lapangan', 'Supervisor', 'Admin Proyek', 'Safety Officer', 'Kustom...'];

  // Handle instan fulfill (+1)
  const handleInstantFulfill = (reqId: string) => {
    setRecruitmentList(prev => prev.map(req => {
      if (req.id === reqId) {
        const updatedFulfilled = Math.min(req.fulfilled + 1, req.target);
        const isCompleted = updatedFulfilled === req.target;
        return {
          ...req,
          fulfilled: updatedFulfilled,
          status: isCompleted ? 'Completed' : 'Open'
        };
      }
      return req;
    }));
    const item = recruitmentList.find(r => r.id === reqId);
    if (item) {
      triggerNotification(`Fulfillment berhasil ditambahkan untuk posisi ${item.role} pada ${item.project}!`);
    }
  };

  // Handle adding a candidate to manpower list and incrementing fulfillment
  const handleHireCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hiringReq || !candidateName.trim()) return;

    // 1. Add to manpowerList
    const newId = `MP-${String(manpowerList.length + 1).padStart(3, '0')}`;
    const newMan: Manpower = {
      id: newId,
      name: candidateName.trim(),
      role: hiringReq.role,
      project: hiringReq.project,
      status: 'Hadir',
      overtimeHours: 0,
      basicSalary: candidateSalary,
      allowance: candidateAllowance,
      overtimeRate: hiringReq.role === 'Supervisor' ? 45000 : hiringReq.role === 'Safety Officer' ? 40000 : hiringReq.role === 'Admin Proyek' ? 35000 : 30000
    };

    setManpowerList(prev => [...prev, newMan]);

    // 2. Increment fulfillment in recruitmentList
    setRecruitmentList(prev => prev.map(req => {
      if (req.id === hiringReq.id) {
        const updatedFulfilled = Math.min(req.fulfilled + 1, req.target);
        const isCompleted = updatedFulfilled === req.target;
        return {
          ...req,
          fulfilled: updatedFulfilled,
          status: isCompleted ? 'Completed' : 'Open'
        };
      }
      return req;
    }));

    triggerNotification(`Karyawan baru "${candidateName.trim()}" (${hiringReq.role}) berhasil ditambahkan ke database & dipekerjakan pada ${hiringReq.project}!`);
    
    // Reset form & close dialog
    setCandidateName('');
    setHiringReq(null);
  };

  // Handle adding new recruitment request
  const handleAddRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const finalProject = newProject === 'Kustom...' ? customProject.trim() : newProject;
    const finalRole = newRole === 'Kustom...' ? customRole.trim() : newRole;

    if (!finalProject || !finalRole) {
      triggerNotification('Mohon lengkapi semua field permintaan.', 'error');
      return;
    }

    const newReq: ProjectRecruitment = {
      id: `REQ-${String(recruitmentList.length + 1).padStart(3, '0')}`,
      project: finalProject,
      role: finalRole,
      target: newTarget,
      fulfilled: 0,
      status: 'Open',
      priority: newPriority,
      requestedDate: new Date().toISOString().split('T')[0]
    };

    setRecruitmentList(prev => [newReq, ...prev]);
    triggerNotification(`Permintaan rekrutmen ${newTarget}x ${finalRole} untuk ${finalProject} berhasil diajukan!`);

    // Reset fields
    setCustomProject('');
    setCustomRole('');
    setNewTarget(5);
    setActiveTab('daftar');
  };

  // Handle deleting a request
  const handleDeleteRequest = (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus permintaan rekrutmen ini?')) {
      setRecruitmentList(prev => prev.filter(req => req.id !== id));
      triggerNotification('Permintaan rekrutmen berhasil dihapus.');
    }
  };

  // Filter list first
  const filteredRecruitmentList = recruitmentList.filter(item => {
    const matchesSearch = item.role.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          item.project.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesProject = selectedProject === 'Semua' || item.project === selectedProject;
    const matchesPriority = selectedPriority === 'Semua' || item.priority === selectedPriority;
    return matchesSearch && matchesProject && matchesPriority;
  });

  // Calculate overall metrics based on filtered list
  const totalTarget = filteredRecruitmentList.reduce((sum, item) => sum + item.target, 0);
  const totalFulfilled = filteredRecruitmentList.reduce((sum, item) => sum + item.fulfilled, 0);
  const remainingOpenings = Math.max(0, totalTarget - totalFulfilled);
  const overallFulfillmentRate = totalTarget > 0 ? Math.round((totalFulfilled / totalTarget) * 100) : 0;

  // Calculate project-by-project summary for Dashboard Widget
  const projectSummaryMap: Record<string, { target: number; fulfilled: number }> = {};
  recruitmentList.forEach(item => {
    if (!projectSummaryMap[item.project]) {
      projectSummaryMap[item.project] = { target: 0, fulfilled: 0 };
    }
    projectSummaryMap[item.project].target += item.target;
    projectSummaryMap[item.project].fulfilled += item.fulfilled;
  });

  const projectSummaryList = Object.entries(projectSummaryMap).map(([name, stats]) => ({
    name,
    target: stats.target,
    fulfilled: stats.fulfilled,
    percentage: stats.target > 0 ? Math.round((stats.fulfilled / stats.target) * 100) : 0
  })).sort((a, b) => b.target - a.target);

  // RENDERING MODE 1: Dashboard Widget (detailed = false)
  if (!detailed) {
    return (
      <Card className="col-span-1 md:col-span-2 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-500" />
                Fulfillment Rekrutmen per Proyek
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Hiring & Sourcing Tracker</span>
            </div>
            {onNavigate && (
              <button 
                onClick={onNavigate}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
              >
                Detail &rarr;
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed mb-4">
            Status pemenuhan (sourcing) manpower di seluruh site aktif. Total kebutuhan: <strong>{totalTarget}</strong>, terpenuhi: <strong className="text-emerald-600">{totalFulfilled}</strong>.
          </p>

          {/* Overall Progress Bar */}
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mb-4">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs font-bold text-slate-700">Rasio Sourcing Keseluruhan</span>
              <span className="text-xs font-bold text-blue-600">{overallFulfillmentRate}%</span>
            </div>
            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
              <div 
                className="h-full bg-blue-600 transition-all duration-500"
                style={{ width: `${overallFulfillmentRate}%` }}
              ></div>
            </div>
          </div>

          {/* List of Projects Sourcing Status */}
          <div className="space-y-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pemenuhan per Site</p>
            {projectSummaryList.slice(0, 3).map((proj) => (
              <div key={proj.name} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-slate-600">{proj.name}</span>
                  <span className="text-slate-900 font-bold">{proj.fulfilled} / {proj.target} ({proj.percentage}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      proj.percentage >= 100 ? "bg-emerald-500" : 
                      proj.percentage >= 50 ? "bg-blue-500" : "bg-amber-400"
                    )}
                    style={{ width: `${proj.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
            {projectSummaryList.length > 3 && (
              <p className="text-[10px] text-center text-slate-400 font-bold mt-1">
                +{projectSummaryList.length - 3} Proyek Lainnya
              </p>
            )}
          </div>
        </div>
      </Card>
    );
  }

  // RENDERING MODE 2: Detailed View
  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div 
          className={cn(
            "fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold animate-bounce",
            notification.type === 'success' 
              ? "bg-emerald-55 text-emerald-900 bg-emerald-50 border-emerald-200" 
              : "bg-rose-50 border-rose-200 text-rose-900"
          )}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600" />
          )}
          {notification.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-100 pb-4 gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" />
            Sourcing & Pelacakan Rekrutmen Manpower
          </h2>
          <p className="text-xs text-slate-500">
            Kelola kebutuhan rekrutmen per proyek secara taktis, rekrut kandidat instan, dan pantau rasio penyerapan manpower.
          </p>
        </div>
      </div>

      {/* Analytics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Total Target (Kebutuhan)</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-900">{totalTarget}</span>
            <span className="text-xs text-slate-400">personil</span>
          </div>
        </div>
        
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Terpenuhi (Sourcing)</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-emerald-600">{totalFulfilled}</span>
            <span className="text-xs text-slate-400">personil</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Sisa Lowongan</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-amber-500">{remainingOpenings}</span>
            <span className="text-xs text-slate-400">belum diisi</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Rasio Fulfillment</span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-bold text-blue-600">{overallFulfillmentRate}%</span>
            <div className="flex-1 max-w-[80px] bg-slate-100 h-2 rounded-full overflow-hidden">
              <div 
                className={cn(
                  "h-full rounded-full",
                  overallFulfillmentRate >= 80 ? "bg-emerald-500" :
                  overallFulfillmentRate >= 50 ? "bg-blue-500" : "bg-amber-500"
                )}
                style={{ width: `${overallFulfillmentRate}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tabs for Recruitment Widget */}
      <div className="flex gap-2 border-b border-slate-100 pb-4 mb-4">
        <button
          onClick={() => setActiveTab('daftar')}
          className={cn(
            "px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer",
            activeTab === 'daftar'
              ? "bg-blue-600 text-white shadow-sm shadow-blue-200"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          )}
        >
          Daftar Kebutuhan
        </button>
        <button
          onClick={() => setActiveTab('permintaan')}
          className={cn(
            "px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
            activeTab === 'permintaan'
              ? "bg-blue-600 text-white shadow-sm shadow-blue-200"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          )}
        >
          <Plus className="w-3.5 h-3.5" />
          Permintaan Manpower Baru
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Main List Column */}
        {activeTab === 'daftar' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm space-y-4">
            
            {/* Filter Panel */}
            <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input 
                  type="text" 
                  placeholder="Cari berdasarkan jabatan atau proyek..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs font-medium pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-lg focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Priority Filter */}
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs text-slate-500 font-bold mr-1">Prioritas:</span>
                {['Semua', 'High', 'Medium', 'Low'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setSelectedPriority(p)}
                    className={cn(
                      "px-2.5 py-1 text-[10px] font-bold rounded-md border transition-all cursor-pointer",
                      selectedPriority === p
                        ? "bg-slate-900 border-slate-900 text-white"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Project Filter Tabs */}
            {!filterProject && (
              <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
                {['Semua', 'Project Site Alpha', 'Project Site Beta', 'Project Site Delta', 'HQ Operations'].map((proj) => (
                  <button
                    key={proj}
                    onClick={() => setSelectedProject(proj)}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer",
                      selectedProject === proj
                        ? "bg-blue-50 text-blue-700 border border-blue-200 font-bold"
                        : "text-slate-600 hover:bg-slate-50 border border-transparent"
                    )}
                  >
                    {proj === 'Semua' ? 'Semua Proyek' : proj}
                  </button>
                ))}
              </div>
            )}

            {/* List of Sourcing Requirements */}
            <div className="space-y-3.5">
              <div className="flex justify-between items-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Daftar Kebutuhan per Proyek ({filteredRecruitmentList.length})
                </p>
                <span className="text-[10px] text-slate-400">Urutkan: Permintaan Terbaru</span>
              </div>

              {filteredRecruitmentList.length === 0 ? (
                <div className="py-12 text-center border-2 border-dashed border-slate-100 rounded-xl">
                  <Briefcase className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs text-slate-400 font-medium">Tidak ada permintaan rekrutmen yang cocok dengan filter.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredRecruitmentList.map((req) => {
                    const percentage = req.target > 0 ? Math.round((req.fulfilled / req.target) * 100) : 0;
                    const isFullySourced = req.fulfilled >= req.target;

                    return (
                      <div 
                        key={req.id} 
                        className={cn(
                          "p-4 rounded-xl border transition-all space-y-3",
                          isFullySourced 
                            ? "bg-slate-50/50 border-slate-200" 
                            : "bg-white border-slate-150 hover:shadow-md"
                        )}
                      >
                        {/* Title and Badge row */}
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-slate-400 font-bold">{req.id}</span>
                              <span className={cn(
                                "px-2 py-0.5 text-[9px] font-extrabold uppercase rounded-full tracking-wider",
                                req.priority === 'High' ? "bg-rose-50 text-rose-700 border border-rose-200" :
                                req.priority === 'Medium' ? "bg-amber-50 text-amber-700 border border-amber-200" :
                                "bg-blue-50 text-blue-700 border border-blue-200"
                              )}>
                                {req.priority} Priority
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-950 mt-1">{req.role}</h4>
                            <span className="text-xs text-slate-500 font-medium">{req.project}</span>
                          </div>

                          <div className="text-right">
                            <span className={cn(
                              "px-2.5 py-1 text-[10px] font-extrabold uppercase rounded-md tracking-wider block",
                              isFullySourced 
                                ? "bg-emerald-100 text-emerald-800" 
                                : "bg-blue-100 text-blue-800"
                            )}>
                              {isFullySourced ? 'Tercapai' : 'Proses Sourcing'}
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-1">Diajukan: {req.requestedDate}</span>
                          </div>
                        </div>

                        {/* Progress bar */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-500">Pemenuhan Personil:</span>
                            <span className="font-bold text-slate-800">
                              {req.fulfilled} dari {req.target} ({percentage}%)
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div 
                              className={cn(
                                "h-full rounded-full transition-all duration-500",
                                percentage >= 100 ? "bg-emerald-500" :
                                percentage >= 50 ? "bg-blue-500" : "bg-amber-400"
                              )}
                              style={{ width: `${Math.min(percentage, 100)}%` }}
                            ></div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex justify-end gap-2 border-t border-slate-50 pt-3">
                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(req.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                            title="Hapus Kebutuhan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleInstantFulfill(req.id)}
                            disabled={isFullySourced}
                            className={cn(
                              "px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer flex items-center gap-1",
                              isFullySourced
                                ? "bg-slate-100 border-slate-200 text-slate-400"
                                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                            )}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Instan +1
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setHiringReq(req);
                              // Auto calculate wage suggestions
                              const baseSalary = req.role === 'Supervisor' ? 6500000 : req.role === 'Safety Officer' ? 5500000 : req.role === 'Admin Proyek' ? 5000000 : 4500000;
                              const allowance = req.role === 'Supervisor' ? 1200000 : req.role === 'Safety Officer' ? 1000000 : req.role === 'Admin Proyek' ? 900000 : 500000;
                              setCandidateSalary(baseSalary);
                              setCandidateAllowance(allowance);
                            }}
                            disabled={isFullySourced}
                            className={cn(
                              "px-3 py-1.5 text-xs font-extrabold rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-1",
                              isFullySourced
                                ? "bg-slate-100 text-slate-400"
                                : "bg-blue-600 text-white hover:bg-blue-700"
                            )}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Pekerjakan Kandidat
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Sidebar Creation Form Column */}
        {activeTab === 'permintaan' && (
        <div className="space-y-4 max-w-2xl mx-auto w-full">
          <Card className="bg-white border-slate-150 shadow-sm">
            <div className="mb-4">
              <CardTitle className="mb-0 flex items-center gap-1.5 text-slate-900">
                <Briefcase className="w-4 h-4 text-blue-500" />
                Permintaan Manpower Baru
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Ajukan Kebutuhan Sourcing</span>
            </div>

            <form onSubmit={handleAddRequest} className="space-y-3.5">
              {/* Project Select */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Pilih Site Proyek</label>
                <select
                  value={newProject}
                  onChange={(e) => setNewProject(e.target.value)}
                  className="w-full text-xs font-medium p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {availableProjects.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {/* Custom Project Input */}
              {newProject === 'Kustom...' && (
                <div className="space-y-1 animate-fade-in">
                  <label className="text-[10px] font-bold text-blue-600 uppercase">Ketik Nama Proyek Baru</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Project Site Gamma"
                    value={customProject}
                    onChange={(e) => setCustomProject(e.target.value)}
                    className="w-full text-xs font-medium p-2.5 bg-slate-50 border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {/* Role Select */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Jabatan / Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full text-xs font-medium p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {availableRoles.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Custom Role Input */}
              {newRole === 'Kustom...' && (
                <div className="space-y-1 animate-fade-in">
                  <label className="text-[10px] font-bold text-blue-600 uppercase">Ketik Nama Jabatan Baru</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Electrical Engineer"
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    className="w-full text-xs font-medium p-2.5 bg-slate-50 border border-blue-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {/* Target & Priority Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Jumlah Target</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={newTarget}
                    onChange={(e) => setNewTarget(parseInt(e.target.value) || 1)}
                    className="w-full text-xs font-bold p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Prioritas</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as any)}
                    className="w-full text-xs font-bold p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  >
                    <option value="High">🚨 High</option>
                    <option value="Medium">⚡ Medium</option>
                    <option value="Low">🟢 Low</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-lg shadow-sm hover:shadow transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Kirim Permintaan
              </button>
            </form>
          </Card>

          {/* Quick tips about project fulfillment */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-150 text-[11px] text-slate-500 space-y-2">
            <h5 className="font-bold text-slate-700 flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-blue-500" />
              Sourcing & Integrasi Database
            </h5>
            <p className="leading-relaxed">
              Modul ini mengelola <strong>kebutuhan sourcing manpower per proyek</strong>. Mengklik tombol <strong>&ldquo;Pekerjakan Kandidat&rdquo;</strong> akan membuka asisten pendaftaran yang secara otomatis menambahkan karyawan baru langsung ke dalam database manpower aktif, menyinkronkan status pembayaran gaji, presensi, dan log rekap operasional secara real-time.
            </p>
          </div>
        </div>
        )}
      </div>

      {/* Hiring Candidate Modal Dialog */}
      {hiringReq && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-150 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-2xl">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-blue-500" />
                  Formulir Mempekerjakan Karyawan
                </h3>
                <span className="text-[10px] text-slate-400 font-mono block mt-0.5">Project Sourcing & Payroll Alignment</span>
              </div>
              <button 
                type="button"
                onClick={() => setHiringReq(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer border-0 bg-transparent"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleHireCandidate} className="p-5 space-y-4">
              <div className="bg-blue-50 border border-blue-100 p-3 rounded-xl space-y-1">
                <p className="text-[10px] text-blue-700 font-bold uppercase">Detail Kebutuhan:</p>
                <p className="text-xs font-bold text-slate-800">{hiringReq.role}</p>
                <p className="text-xs text-slate-600">{hiringReq.project}</p>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Nama Lengkap Kandidat / Karyawan</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ketik nama lengkap karyawan..."
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  className="w-full text-xs font-medium p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Gaji Pokok bulanan (Rp)</label>
                  <input
                    type="number"
                    step={100000}
                    required
                    value={candidateSalary}
                    onChange={(e) => setCandidateSalary(parseInt(e.target.value) || 0)}
                    className="w-full text-xs font-bold p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Tunjangan Site (Rp)</label>
                  <input
                    type="number"
                    step={50000}
                    required
                    value={candidateAllowance}
                    onChange={(e) => setCandidateAllowance(parseInt(e.target.value) || 0)}
                    className="w-full text-xs font-bold p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="text-[10px] text-slate-400">
                💡 Sistem akan menetapkan tarif lembur standar secara otomatis dan mengaktifkan status absensi awal sebagai &ldquo;Hadir&rdquo;.
              </div>

              <div className="flex gap-2.5 justify-end border-t border-slate-50 pt-4 mt-2">
                <button
                  type="button"
                  onClick={() => setHiringReq(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer bg-transparent"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer"
                >
                  Konfirmasi & Rekrut
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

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
