import React, { useState, useEffect } from 'react';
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
import { useSocket } from '../context/SocketContext';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';
import { api } from '../lib/api';
import { ProjectRecruitment, DEFAULT_PROJECT_RECRUITMENT } from './constants';
import { useConfirm } from '../context/ConfirmContext';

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

  const { manpowerList, setManpowerList, availableRoles: refRoles, availableProjects: refProjects } = useAppContext();
  const askConfirm = useConfirm();

  // Ambil data Rekrutmen asli dari backend. Fallback ke DEFAULT_PROJECT_RECRUITMENT
  // kalau backend belum jalan.
  const [recruitmentList, setRecruitmentList] = useState<ProjectRecruitment[]>(DEFAULT_PROJECT_RECRUITMENT);

  useEffect(() => {
    api.get('/api/recruitment')
      .then((data) => data)
      .then((data: any[]) => {
        const mapped: ProjectRecruitment[] = data.map((r) => ({
          id: r.reqId,
          project: r.project,
          role: r.role,
          target: r.target,
          fulfilled: r.fulfilled,
          status: r.status,
          priority: r.priority,
          requestedDate: r.requestedDate,
        }));
        setRecruitmentList(mapped);
      })
      .catch(() => console.warn('Gagal ambil data Rekrutmen dari backend, pakai data contoh dulu.'));
  }, []);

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

  // Referensi Role & Project dari context (konek ke "Kelola Role & Project" di halaman
  // Project) - jadi kalau ditambah di sana, otomatis muncul juga di sini.
  const availableProjects = [...refProjects, 'Kustom...'];
  const availableRoles = [...refRoles, 'Kustom...'];

  // ---- Sinkronisasi realtime ----
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const petakan = (r: any): ProjectRecruitment => ({
      id: r.reqId, project: r.project, role: r.role, target: r.target,
      fulfilled: r.fulfilled, status: r.status, priority: r.priority,
      requestedDate: r.requestedDate,
    });
    const onUbah = (raw: any) => {
      const item = petakan(raw);
      setRecruitmentList((prev) => {
        const i = prev.findIndex((x) => x.id === item.id);
        if (i >= 0) { const next = [...prev]; next[i] = item; return next; }
        return [item, ...prev];
      });
    };
    const onHapus = (p: { id: string }) => setRecruitmentList((prev) => prev.filter((x) => x.id !== p.id));
    socket.on('recruitment:created', onUbah);
    socket.on('recruitment:updated', onUbah);
    socket.on('recruitment:deleted', onHapus);
    return () => {
      socket.off('recruitment:created', onUbah);
      socket.off('recruitment:updated', onUbah);
      socket.off('recruitment:deleted', onHapus);
    };
  }, [socket]);

  // Handle instan fulfill (+1)
  const handleInstantFulfill = (reqId: string) => {
    const before = recruitmentList.find(r => r.id === reqId);
    let updatedReq: ProjectRecruitment | null = null;
    setRecruitmentList(prev => prev.map(req => {
      if (req.id === reqId) {
        const updatedFulfilled = Math.min(req.fulfilled + 1, req.target);
        const isCompleted = updatedFulfilled === req.target;
        updatedReq = { ...req, fulfilled: updatedFulfilled, status: isCompleted ? 'Completed' : 'Open' };
        return updatedReq;
      }
      return req;
    }));
    if (updatedReq) {
      api.put(`/api/recruitment/${reqId}`, { fulfilled: (updatedReq as ProjectRecruitment).fulfilled, status: (updatedReq as ProjectRecruitment).status }).catch((err) => {
        console.error('Gagal update fulfillment Rekrutmen ke backend:', err);
        if (before) setRecruitmentList((prev) => prev.map((r) => (r.id === reqId ? before : r)));
        alert(`Gagal menyimpan perubahan ke database: ${err.message}`);
      });
    }
    const item = recruitmentList.find(r => r.id === reqId);
    if (item) {
      triggerNotification(`Fulfillment berhasil ditambahkan untuk posisi ${item.role} pada ${item.project}!`);
    }
  };

  // Handle adding a candidate to manpower list and incrementing fulfillment
  const handleHireCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hiringReq || !candidateName.trim()) return;

    // 1. Add to manpowerList - ID dari angka tertinggi yang beneran ada, bukan
    // jumlah baris, biar nggak nabrak ID yang udah kepakai di database.
    const maxMpNum = manpowerList.reduce((max, m) => {
      const match = m.id.match(/^MP-(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    const newId = `MP-${String(maxMpNum + 1).padStart(3, '0')}`;
    const newMan: Manpower = {
      id: newId,
      name: candidateName.trim(),
      role: hiringReq.role,
      project: hiringReq.project,
      status: 'Tidak Hadir',
      overtimeHours: 0,
      basicSalary: candidateSalary,
      allowance: candidateAllowance,
      overtimeRate: hiringReq.role === 'Supervisor' ? 45000 : hiringReq.role === 'Safety Officer' ? 40000 : hiringReq.role === 'Admin Proyek' ? 35000 : 30000
    };

    setManpowerList(prev => [...prev, newMan]);

    // 2. Increment fulfillment in recruitmentList
    const beforeReq = recruitmentList.find(r => r.id === hiringReq.id);
    let updatedReq: ProjectRecruitment | null = null;
    setRecruitmentList(prev => prev.map(req => {
      if (req.id === hiringReq.id) {
        const updatedFulfilled = Math.min(req.fulfilled + 1, req.target);
        const isCompleted = updatedFulfilled === req.target;
        updatedReq = { ...req, fulfilled: updatedFulfilled, status: isCompleted ? 'Completed' : 'Open' };
        return updatedReq;
      }
      return req;
    }));
    if (updatedReq) {
      api.put(`/api/recruitment/${hiringReq.id}`, { fulfilled: (updatedReq as ProjectRecruitment).fulfilled, status: (updatedReq as ProjectRecruitment).status }).catch((err) => {
        console.error('Gagal update fulfillment Rekrutmen ke backend:', err);
        if (beforeReq) setRecruitmentList((prev) => prev.map((r) => (r.id === hiringReq.id ? beforeReq : r)));
        alert(`Gagal menyimpan perubahan fulfillment ke database: ${err.message}`);
      });
    }

    // Sync manpower baru ke backend juga
    api.post('/api/manpower', {
      employeeId: newMan.id,
      name: newMan.name,
      role: newMan.role,
      project: newMan.project,
      status: newMan.status,
      overtimeHours: newMan.overtimeHours,
      basicSalary: newMan.basicSalary || 0,
      allowance: newMan.allowance || 0,
      overtimeRate: newMan.overtimeRate || 0,
    }).catch((err) => {
      console.error('Gagal simpan manpower hasil hire ke backend:', err);
      setManpowerList((prev) => prev.filter((m) => m.id !== newMan.id));
      alert(`Gagal menyimpan karyawan hasil hire ke database: ${err.message}\n\nData TIDAK tersimpan, coba ulangi.`);
    });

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

    // ID dari angka tertinggi yang beneran ada, bukan jumlah baris, biar nggak
    // nabrak ID yang udah kepakai di database.
    const maxReqNum = recruitmentList.reduce((max, r) => {
      const match = r.id.match(/^REQ-(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    const newReq: ProjectRecruitment = {
      id: `REQ-${String(maxReqNum + 1).padStart(3, '0')}`,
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

    api.post('/api/recruitment', {
      reqId: newReq.id,
      project: newReq.project,
      role: newReq.role,
      target: newReq.target,
      fulfilled: newReq.fulfilled,
      status: newReq.status,
      priority: newReq.priority,
      requestedDate: newReq.requestedDate,
    }).catch((err) => {
      console.error('Gagal simpan permintaan Rekrutmen baru ke backend:', err);
      setRecruitmentList((prev) => prev.filter((r) => r.id !== newReq.id));
      alert(`Gagal menyimpan permintaan rekrutmen ke database: ${err.message}\n\nData TIDAK tersimpan.`);
    });

    // Reset fields
    setCustomProject('');
    setCustomRole('');
    setNewTarget(5);
    setActiveTab('daftar');
  };

  // Handle deleting a request
  const handleDeleteRequest = async (id: string) => {
    if (await askConfirm('Apakah kamu yakin mau menghapus permintaan rekrutmen ini?', { title: 'Hapus Permintaan Rekrutmen', danger: true })) {
      const before = recruitmentList.find(r => r.id === id);
      setRecruitmentList(prev => prev.filter(req => req.id !== id));
      api.delete(`/api/recruitment/${id}`).catch((err) => {
        console.error('Gagal hapus Rekrutmen di backend:', err);
        if (before) setRecruitmentList((prev) => [before, ...prev]);
        alert(`Gagal menghapus dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
      });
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
                {['Semua', ...refProjects].map((proj) => (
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
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-slate-150 shadow-2xl animate-in zoom-in-95 duration-200">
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