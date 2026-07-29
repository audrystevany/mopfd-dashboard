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
import { STATUS_COLORS, COLORS } from './constants';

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
