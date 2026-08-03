import React from 'react';
import { 
  Award, BarChart3, AlertTriangle, Briefcase, UserPlus, MapPin, Receipt, Settings, X, Pencil, Check
} from 'lucide-react';
import { 
  KpiLeaderboardWidget, RecruitmentWidget, MandaysRecapWidget 
} from './Widgets';
import { WarningLetterWidget } from './WarningLetterWidget';
import { ProjectInvoiceListWidget } from './Projectinvoicelistwidget';
import { Role } from '../types';
import { cn } from '../lib/utils';
import { useAppContext } from '../store';

interface ProjectModuleWidgetProps {
  role: Role;
  activeTab: 'rekrutmen' | 'kpi' | 'mandays' | 'sp' | 'invoice';
  setActiveTab: (tab: 'rekrutmen' | 'kpi' | 'mandays' | 'sp' | 'invoice') => void;
  rbacSettings?: Record<Role, Record<string, boolean>>;
  detailed?: boolean;
}

export function ProjectModuleWidget({ 
  role, 
  activeTab, 
  setActiveTab, 
  rbacSettings,
  detailed
}: ProjectModuleWidgetProps) {
  const {
    manpowerList,
    availableRoles: refRoles,
    setAvailableRoles: setRefRoles,
    availableProjects: refProjects,
    setAvailableProjects: setRefProjects,
    projectMeta,
    setProjectMeta,
  } = useAppContext();
  // Default to null, so it shows the project selection menu first
  const [selectedProject, setSelectedProject] = React.useState<string | null>(null);

  // Scroll ke atas tiap kali pindah masuk/keluar detail satu proyek, biar nggak
  // "nyangkut" di posisi scroll halaman sebelumnya.
  React.useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [selectedProject]);

  // Daftar situs yang ditampilkan di halaman ini = daftar referensi Project yang
  // dikelola lewat "Kelola Role & Project" (bukan cuma proyek yang sudah ada
  // manpower-nya) - supaya proyek yang BARU ditambah langsung muncul di sini juga,
  // dengan headcount 0 sampai ada karyawan yang di-assign ke situ. Digabung juga
  // sama proyek yang mungkin ada di data manpower tapi belum masuk referensi,
  // biar nggak ada site yang "hilang" dari daftar.
  const availableProjects = React.useMemo(() => {
    const fromManpower = Array.from(new Set(manpowerList.map(m => m.project))).filter(Boolean);
    const merged = Array.from(new Set([...refProjects, ...fromManpower]));
    return ['Semua', ...merged];
  }, [refProjects, manpowerList]);

  // --------------------------------------------------------------------
  // Kelola Role & Project - dipindahkan ke sini (depan Modul Proyek) dari
  // Basis Data Payroll, karena referensi Role/Jabatan & Proyek ini dipakai
  // di banyak tempat (Assign Gaji, Tambah Karyawan, dll), jadi lebih pas
  // dikelola dari halaman Project. Datanya di context global, jadi tetap
  // konek ke semua tempat lain yang pakai daftar ini.
  // --------------------------------------------------------------------
  const [showRoleProjectSettings, setShowRoleProjectSettings] = React.useState(false);
  const [newRoleInput, setNewRoleInput] = React.useState("");
  const [newProjectInput, setNewProjectInput] = React.useState("");

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (newRoleInput.trim() && !refRoles.includes(newRoleInput.trim())) {
      setRefRoles([...refRoles, newRoleInput.trim()]);
      setNewRoleInput("");
    }
  };
  const handleRemoveRole = (roleToRemove: string) => {
    setRefRoles(refRoles.filter(r => r !== roleToRemove));
  };
  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectInput.trim() && !refProjects.includes(newProjectInput.trim())) {
      setRefProjects([...refProjects, newProjectInput.trim()]);
      setNewProjectInput("");
    }
  };
  const handleRemoveProject = (projectToRemove: string) => {
    setRefProjects(refProjects.filter(p => p !== projectToRemove));
  };

  // Default kalau proyek belum pernah diisi PM/Divisi/Status-nya
  const getProjectMeta = (proj: string) => projectMeta[proj] || { manager: '', divisi: '', status: 'Belum Mulai' as const };

  // Pola Edit/Simpan (bukan langsung editable) - biar nggak gampang kesenggol.
  // Klik "Edit" dulu baru bisa ubah, klik "Simpan" buat commit, atau "Batal" buat batalin.
  const [editingMetaProject, setEditingMetaProject] = React.useState<string | null>(null);
  const [metaDraft, setMetaDraft] = React.useState<{ manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai' }>({ manager: '', divisi: '', status: 'Belum Mulai' });

  const startEditMeta = (proj: string) => {
    setEditingMetaProject(proj);
    setMetaDraft(getProjectMeta(proj));
  };
  const cancelEditMeta = () => setEditingMetaProject(null);
  const saveEditMeta = (proj: string) => {
    setProjectMeta((prev) => ({ ...prev, [proj]: metaDraft }));
    setEditingMetaProject(null);
  };

  const STATUS_BADGE_CLASS: Record<string, string> = {
    'Belum Mulai': 'bg-slate-100 text-slate-600',
    'Sedang Berjalan': 'bg-blue-100 text-blue-700',
    'Selesai': 'bg-emerald-100 text-emerald-700',
  };

  const roleProjectPanel = (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
      <button
        onClick={() => setShowRoleProjectSettings(!showRoleProjectSettings)}
        className="flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
      >
        <Settings className="w-3.5 h-3.5 text-slate-600" />
        Kelola Role & Project
      </button>

      {showRoleProjectSettings && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-3 space-y-4">
          <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-2">Kelola Referensi Role & Project</h4>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Manage Roles */}
            <div>
              <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-2">Daftar Role / Jabatan</h5>
              <ul className="space-y-2 mb-3 max-h-32 overflow-y-auto">
                {refRoles.map(r => (
                  <li key={r} className="flex items-center justify-between bg-white px-2 py-1.5 rounded border border-slate-100 text-xs font-semibold text-slate-700">
                    {r}
                    <button onClick={() => handleRemoveRole(r)} className="text-slate-400 hover:text-rose-600 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
                {refRoles.length === 0 && (
                  <li className="text-[10px] text-slate-400 text-center py-2">Belum ada role</li>
                )}
              </ul>
              <form onSubmit={handleAddRole} className="flex gap-2">
                <input
                  type="text"
                  value={newRoleInput}
                  onChange={(e) => setNewRoleInput(e.target.value)}
                  placeholder="Tambah Role Baru..."
                  className="flex-1 bg-white border border-slate-200 p-1.5 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <button type="submit" className="px-2.5 py-1.5 bg-slate-900 text-white rounded text-xs font-bold hover:bg-slate-800 transition-colors">
                  Tambah
                </button>
              </form>
            </div>

            {/* Manage Projects */}
            <div>
              <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-2">Daftar Lokasi Proyek</h5>
              <ul className="space-y-2 mb-3 max-h-32 overflow-y-auto">
                {refProjects.map(p => (
                  <li key={p} className="flex items-center justify-between bg-white px-2 py-1.5 rounded border border-slate-100 text-xs font-semibold text-slate-700">
                    {p}
                    <button onClick={() => handleRemoveProject(p)} className="text-slate-400 hover:text-rose-600 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
                {refProjects.length === 0 && (
                  <li className="text-[10px] text-slate-400 text-center py-2">Belum ada project</li>
                )}
              </ul>
              <form onSubmit={handleAddProject} className="flex gap-2">
                <input
                  type="text"
                  value={newProjectInput}
                  onChange={(e) => setNewProjectInput(e.target.value)}
                  placeholder="Tambah Project Baru..."
                  className="flex-1 bg-white border border-slate-200 p-1.5 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <button type="submit" className="px-2.5 py-1.5 bg-slate-900 text-white rounded text-xs font-bold hover:bg-slate-800 transition-colors">
                  Tambah
                </button>
              </form>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowRoleProjectSettings(false)}
              className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors font-bold text-xs"
            >
              Tutup Referensi
            </button>
          </div>
        </div>
      )}
    </div>
  );
  
  // Tab permissions based on the original module IDs
  const tabs = [
    { 
      id: 'rekrutmen' as const, 
      moduleId: 'm8',
      name: 'Pelacakan Rekrutmen', 
      desc: 'Sourcing & Hiring Manpower',
      icon: UserPlus 
    },
    { 
      id: 'kpi' as const, 
      moduleId: 'm2',
      name: 'KPI Manpower', 
      desc: 'Performance Leaderboard',
      icon: Award 
    },
    { 
      id: 'mandays' as const, 
      moduleId: 'm9',
      name: 'Rekap Manday & Manpower', 
      desc: 'Operational Logs & Attendance',
      icon: BarChart3 
    },
    { 
      id: 'sp' as const, 
      moduleId: 'm12',
      name: 'Surat Peringatan', 
      desc: 'Compliance & Discipline',
      icon: AlertTriangle 
    },
    { 
      id: 'invoice' as const, 
      moduleId: 'm7',
      name: 'Rekap Invoice', 
      desc: 'Pelacakan Invoice Klien',
      icon: Receipt 
    }
  ];

  // Filter tabs that current role has access to
  const visibleTabs = tabs.filter(tab => {
    if (!rbacSettings) return true;
    return rbacSettings[role]?.[tab.moduleId] ?? false;
  });

  // If active tab is not visible, select the first visible tab
  React.useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some(t => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [role, visibleTabs, activeTab, setActiveTab]);

  if (visibleTabs.length === 0) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <h4 className="text-sm font-bold text-rose-800">Akses Ditolak</h4>
        <p className="text-xs text-rose-600 mt-1">
          Anda tidak memiliki izin untuk mengakses sub-modul apa pun di dalam Modul Proyek.
        </p>
      </div>
    );
  }

  const ActiveTabIcon = tabs.find(t => t.id === activeTab)?.icon || Briefcase;

  if (selectedProject === null) {
    return (
      <div className="space-y-6">
        {roleProjectPanel}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-blue-600/10 text-blue-600 rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">Modul Proyek (Manajemen Terintegrasi)</h1>
              <p className="text-xs text-slate-500">
                Pilih situs proyek di bawah untuk mengelola KPI, Rekrutmen, Absensi, dan Tindakan Disiplin (SP) khusus untuk site tersebut.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-blue-600" />
              Daftar Situs & Proyek Aktif
            </h2>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50">
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama Situs / Proyek</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Project Manager</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Divisi</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Status</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Edit Info</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Jumlah Manpower</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {availableProjects.map((proj) => {
                  const headcount = proj === 'Semua' 
                    ? manpowerList.length 
                    : manpowerList.filter(m => m.project === proj).length;

                  return (
                    <tr 
                      key={proj}
                      onClick={() => setSelectedProject(proj)}
                      className="group cursor-pointer transition-all hover:bg-slate-50"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors bg-slate-100 text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-600">
                            <MapPin className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors">
                              {proj === 'Semua' ? 'Seluruh Site Proyek' : proj}
                            </div>
                          </div>
                        </div>
                      </td>
                      {(() => {
                        const isEditingRow = editingMetaProject === proj;
                        const meta = getProjectMeta(proj);
                        return (
                          <>
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={metaDraft.manager}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, manager: e.target.value }))}
                                  placeholder="Nama PM..."
                                  className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              ) : (
                                <span className="text-xs font-medium text-slate-700">{meta.manager || <span className="text-slate-300">Belum diisi</span>}</span>
                              )}
                            </td>
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <input
                                  type="text"
                                  value={metaDraft.divisi}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, divisi: e.target.value }))}
                                  placeholder="Divisi..."
                                  className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              ) : (
                                <span className="text-xs font-medium text-slate-700">{meta.divisi || <span className="text-slate-300">Belum diisi</span>}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <select
                                  value={metaDraft.status}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, status: e.target.value as 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai' }))}
                                  className="bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-[10px] font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                  <option value="Belum Mulai">Belum Mulai</option>
                                  <option value="Sedang Berjalan">Sedang Berjalan</option>
                                  <option value="Selesai">Selesai</option>
                                </select>
                              ) : (
                                <span className={cn("inline-block px-2.5 py-1 rounded-full text-[10px] font-bold", STATUS_BADGE_CLASS[meta.status])}>
                                  {meta.status}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    onClick={() => saveEditMeta(proj)}
                                    className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded transition-colors"
                                    title="Simpan"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={cancelEditMeta}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded transition-colors"
                                    title="Batal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => startEditMeta(proj)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold rounded-lg transition-colors"
                                  title="Edit Project Manager, Divisi, & Status"
                                >
                                  <Pencil className="w-3 h-3" /> Edit
                                </button>
                              )}
                            </td>
                          </>
                        );
                      })()}
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-mono font-semibold text-slate-600 shadow-sm">
                          {headcount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          className="px-3 py-1.5 text-[10px] font-bold rounded-lg transition-all bg-white border border-slate-200 text-slate-600 group-hover:border-slate-300 group-hover:bg-slate-50"
                        >
                          Kelola Proyek
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Module Navigation Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header and overview info */}
        <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-col space-y-3">
            <button 
              onClick={() => setSelectedProject(null)}
              className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 hover:text-blue-600 transition-colors w-fit cursor-pointer"
            >
              <span className="text-lg leading-none">&larr;</span> Kembali ke Daftar Proyek
            </button>
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-blue-600/10 text-blue-600 rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  {selectedProject === 'Semua' ? 'Seluruh Site Proyek' : selectedProject}
                </h1>
                <p className="text-xs text-slate-500">
                  Manajemen operasional dan evaluasi performa untuk area ini.
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 shadow-sm shrink-0 font-mono">
            Active: {tabs.find(t => t.id === activeTab)?.name}
          </div>
        </div>

        {/* Tab Selector Links */}
        <div className="flex flex-col sm:flex-row border-b border-slate-100 bg-white">
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex-1 flex items-center px-6 py-4 text-left border-b-2 sm:border-b-2 sm:border-r last:border-r-0 transition-all cursor-pointer",
                  isActive 
                    ? "border-b-blue-600 bg-blue-50/20 text-blue-700 font-bold" 
                    : "border-b-transparent text-slate-500 hover:bg-slate-50/50 hover:text-slate-800"
                )}
              >
                <Icon className={cn("w-5 h-5 mr-3 shrink-0", isActive ? "text-blue-600" : "text-slate-400")} />
                <div>
                  <div className="text-xs font-bold leading-tight">{tab.name}</div>
                  <div className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">{tab.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Render Active Sub-module Container */}
      <div className="animate-fade-in bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        {activeTab === 'rekrutmen' && (
          <RecruitmentWidget role={role} detailed={true} filterProject={selectedProject} />
        )}
        {activeTab === 'kpi' && (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                KPI Manpower & Performance Leaderboard
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Kelola penilaian kinerja berkala, pantau tren kenaikan nilai, dan apresiasi personil terbaik di lapangan.
              </p>
            </div>
            <KpiLeaderboardWidget role={role} filterProject={selectedProject} />
          </div>
        )}
        {activeTab === 'mandays' && (
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-500" />
                Rekap Mandays & Utilisasi Manpower
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Laporan komprehensif jumlah hari kerja (mandays) per proyek berdasarkan rekap absensi harian yang tersinkronisasi.
              </p>
            </div>
            <MandaysRecapWidget role={role} filterProject={selectedProject} />
          </div>
        )}
        {activeTab === 'sp' && (
          <WarningLetterWidget role={role} detailed={true} filterProject={selectedProject} />
        )}
        {activeTab === 'invoice' && (
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-500" />
                List Invoice
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Rekap tagihan per termin (read-only) - Fix Cost, Var Cost, Management Fee (5%), Pph23 (2%), dan status pembayaran. Data yang sama dengan Pelacakan Invoice Klien.
              </p>
            </div>
            <ProjectInvoiceListWidget role={role} />
          </div>
        )}
      </div>
    </div>
  );
}