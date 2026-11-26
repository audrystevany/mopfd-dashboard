import React from 'react';
import { 
  Award, BarChart3, AlertTriangle, Briefcase, UserPlus, MapPin, Receipt, Settings, X, Pencil, Check, Trash2, Search, Wallet
} from 'lucide-react';
import { 
  KpiLeaderboardWidget, RecruitmentWidget, MandaysRecapWidget 
} from './Widgets';
import { WarningLetterWidget } from './WarningLetterWidget';
import { ProjectInvoiceListWidget } from './Projectinvoicelistwidget';
import { ProjectSalaryWidget } from './ProjectSalaryWidget';
import { Role } from '../types';
import { cn } from '../lib/utils';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { useConfirm } from '../context/ConfirmContext';
import { DIVISION_OPTIONS } from '../lib/divisions';

interface ProjectModuleWidgetProps {
  role: Role;
  activeTab: 'rekrutmen' | 'kpi' | 'mandays' | 'gaji' | 'sp' | 'invoice';
  setActiveTab: (tab: 'rekrutmen' | 'kpi' | 'mandays' | 'gaji' | 'sp' | 'invoice') => void;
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
    projectHistory,
    setProjectHistory,
    salaryHistory,
    rateHistory,
  } = useAppContext();
  const askConfirm = useConfirm();
  // Default to null, so it shows the project selection menu first
  const [selectedProject, setSelectedProject] = React.useState<string | null>(null);
  const [projectSearch, setProjectSearch] = React.useState("");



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
    const value = newRoleInput.trim();
    if (value && !refRoles.includes(value)) {
      setRefRoles([...refRoles, value]);
      setNewRoleInput("");
      api.post('/api/reference-list', { type: 'role', value }).catch((err) => {
        console.error('Gagal simpan Role baru ke backend:', err);
        setRefRoles((prev) => prev.filter((r) => r !== value));
        alert(`Gagal menyimpan Role ke database: ${err.message}\n\nData TIDAK tersimpan.`);
      });
    }
  };
  const handleRemoveRole = async (roleToRemove: string) => {
    // Role ini juga dipakai sebagai pilihan Posisi di Gaji & Posisi - minta
    // konfirmasi dulu. Data gaji/absensi lama yang udah pakai posisi ini
    // TIDAK ikut kehapus, cuma nggak bisa dipilih lagi buat data baru.
    const usedCount = salaryHistory.filter((s) => s.position === roleToRemove).length + rateHistory.filter((r) => r.position === roleToRemove).length;
    const usedNote = usedCount > 0
      ? `\n\nRole ini masih dipakai di ${usedCount} periode Gaji & Posisi. Data itu tetap aman (tidak ikut terhapus), tapi role ini tidak bisa dipilih lagi untuk data baru.`
      : '';
    if (!(await askConfirm(`Apakah kamu yakin mau menghapus role "${roleToRemove}"?${usedNote}`, { title: 'Hapus Role / Posisi', danger: true }))) return;
    const before = refRoles;
    setRefRoles(refRoles.filter(r => r !== roleToRemove));
    api.delete(`/api/reference-list/role/${encodeURIComponent(roleToRemove)}`).catch((err) => {
      console.error('Gagal hapus Role di backend:', err);
      setRefRoles(before);
      alert(`Gagal menghapus Role dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };
  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    const value = newProjectInput.trim();
    if (value && !refProjects.includes(value)) {
      setRefProjects([...refProjects, value]);
      setNewProjectInput("");
      api.post('/api/reference-list', { type: 'project', value }).catch((err) => {
        console.error('Gagal simpan Project baru ke backend:', err);
        setRefProjects((prev) => prev.filter((p) => p !== value));
        alert(`Gagal menyimpan Project ke database: ${err.message}\n\nData TIDAK tersimpan.`);
      });
    }
  };
  const handleRemoveProject = (projectToRemove: string) => {
    const before = refProjects;
    setRefProjects(refProjects.filter(p => p !== projectToRemove));
    api.delete(`/api/reference-list/project/${encodeURIComponent(projectToRemove)}`).catch((err) => {
      console.error('Gagal hapus Project di backend:', err);
      setRefProjects(before);
      alert(`Gagal menghapus Project dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };

  // Default kalau proyek belum pernah diisi PM/Divisi/Status/Tanggal-nya
  const getProjectMeta = (proj: string) => projectMeta[proj] || { manager: '', divisi: '', status: 'Belum Mulai' as const, dateStart: '', dateEnd: '' };

  // Pola Edit/Simpan (bukan langsung editable) - biar nggak gampang kesenggol.
  // Klik "Edit" dulu baru bisa ubah, klik "Simpan" buat commit, atau "Batal" buat batalin.
  const [editingMetaProject, setEditingMetaProject] = React.useState<string | null>(null);
  const [metaDraft, setMetaDraft] = React.useState<{ manager: string; divisi: string; status: 'Belum Mulai' | 'Sedang Berjalan' | 'Selesai'; dateStart: string; dateEnd: string }>({ manager: '', divisi: '', status: 'Belum Mulai', dateStart: '', dateEnd: '' });

  // Edit tanggal PENUGASAN karyawan (beda dari tanggal proyek) - satu baris
  // per entri di Riwayat Penempatan Proyek (ProjectPlacementEntry).
  const [editingPlacementId, setEditingPlacementId] = React.useState<string | null>(null);
  const [placementDraft, setPlacementDraft] = React.useState<{ dateStart: string; dateEnd: string }>({ dateStart: '', dateEnd: '' });
  const [showTeamPanel, setShowTeamPanel] = React.useState(false);
  const [teamSearch, setTeamSearch] = React.useState("");

  const startEditPlacement = (entry: { id: string; dateStart: string; dateEnd: string | null }) => {
    setEditingPlacementId(entry.id);
    setPlacementDraft({ dateStart: entry.dateStart, dateEnd: entry.dateEnd || '' });
  };
  const cancelEditPlacement = () => setEditingPlacementId(null);
  const saveEditPlacement = (entryId: string) => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    // Karyawan dianggap masih aktif kalau belum ada tanggal selesai, ATAU
    // tanggal selesainya masih di masa depan.
    const stillActive = !placementDraft.dateEnd || placementDraft.dateEnd >= today;
    setProjectHistory((prev) => prev.map((p) => (
      p.id === entryId ? { ...p, dateStart: placementDraft.dateStart, dateEnd: placementDraft.dateEnd || null, isActive: stillActive } : p
    )));
    api.put(`/api/project-placements/${entryId}`, {
      dateStart: placementDraft.dateStart,
      dateEnd: placementDraft.dateEnd || null,
      isActive: stillActive,
    }).catch((err) => {
      console.error('Gagal update tanggal penugasan ke backend:', err);
      alert(`Gagal menyimpan perubahan tanggal penugasan ke database: ${err.message}`);
    });
    setEditingPlacementId(null);
  };

  const handleDeletePlacement = async (entry: { id: string; project: string; manpowerId: string }) => {
    const person = manpowerList.find((m) => m.id === entry.manpowerId);
    if (!(await askConfirm(`Hapus penugasan ${person?.name || entry.manpowerId} di proyek "${entry.project}" ini?\n\nIni cuma menghapus riwayat penugasannya, bukan data karyawannya.`, { title: 'Hapus Penugasan', danger: true }))) return;
    const before = projectHistory.find((p) => p.id === entry.id);
    setProjectHistory((prev) => prev.filter((p) => p.id !== entry.id));
    api.delete(`/api/project-placements/${entry.id}`).catch((err) => {
      // 404 = record ini emang udah nggak ada di database (misal sisa data
      // lama yang emang gagal tersimpan sebelumnya) - hasil akhirnya SAMA
      // kayak berhasil dihapus, jadi nggak perlu di-rollback/tampilin error.
      if (err?.message?.includes('(404)')) return;
      console.error('Gagal hapus Riwayat Penempatan di backend:', err);
      if (before) setProjectHistory((prev) => [before, ...prev]);
      alert(`Gagal menghapus dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
    });
  };

  const startEditMeta = (proj: string) => {
    setEditingMetaProject(proj);
    setMetaDraft(getProjectMeta(proj));
  };
  const cancelEditMeta = () => setEditingMetaProject(null);
  const saveEditMeta = (proj: string) => {
    setProjectMeta((prev) => ({ ...prev, [proj]: metaDraft }));
    setEditingMetaProject(null);
    // Sinkronkan ke backend juga (upsert by nama proyek) - biar nggak ilang pas refresh.
    api.post('/api/project-meta', {
      projectName: proj,
      manager: metaDraft.manager || null,
      divisi: metaDraft.divisi || null,
      status: metaDraft.status,
      dateStart: metaDraft.dateStart || null,
      dateEnd: metaDraft.dateEnd || null,
    }).catch((err) => {
      console.error('Gagal simpan Meta Proyek ke backend:', err);
      alert(`Gagal menyimpan info proyek ke database: ${err.message}\n\nCoba ulangi lagi.`);
    });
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
      id: 'gaji' as const, 
      moduleId: 'm3',
      name: 'Gaji & Posisi', 
      desc: 'Posisi, Gaji & Riwayatnya',
      icon: Wallet 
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

          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Cari nama proyek/situs..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
            />
          </div>

          {/* Dashboard Ringkasan - dihitung otomatis dari data master proyek
              (projectMeta), jadi begitu status/info proyek berubah, angka di
              sini ikut ke-update otomatis juga. */}
          {(() => {
            const realProjects = availableProjects.filter((p) => p !== 'Semua');
            const total = realProjects.length;
            const onGoing = realProjects.filter((p) => getProjectMeta(p).status === 'Sedang Berjalan').length;
            const notStarted = realProjects.filter((p) => getProjectMeta(p).status === 'Belum Mulai').length;
            const completed = realProjects.filter((p) => getProjectMeta(p).status === 'Selesai').length;
            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Proyek</span>
                  <span className="text-xl font-bold text-slate-800 block mt-0.5">{total}</span>
                </div>
                <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
                  <span className="text-[9px] font-bold text-blue-500 uppercase tracking-wider block">On Going</span>
                  <span className="text-xl font-bold text-blue-700 block mt-0.5">{onGoing}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Not Started</span>
                  <span className="text-xl font-bold text-slate-600 block mt-0.5">{notStarted}</span>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                  <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-wider block">Completed</span>
                  <span className="text-xl font-bold text-emerald-700 block mt-0.5">{completed}</span>
                </div>
              </div>
            );
          })()}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50">
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama Situs / Proyek</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Project Manager</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Divisi</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Status</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tanggal Mulai</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tanggal Selesai</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Edit Info</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">Jumlah Manpower</th>
                  <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {availableProjects.filter((proj) => proj.toLowerCase().includes(projectSearch.toLowerCase())).map((proj) => {
                  // FIX: dulu headcount diambil dari manpowerList.project (kolom
                  // tunggal per karyawan), jadi kalau seseorang aktif di 2+ proyek
                  // sekaligus, dia cuma "kehitung" di SATU proyek dan proyek lain
                  // yang dia pegang jadi kebaca kurang (0/1 padahal harusnya lebih).
                  // Sekarang dihitung dari projectHistory (ProjectPlacementEntry)
                  // yang isActive=true - itu sumber kebenaran keanggotaan proyek,
                  // dan mendukung satu karyawan aktif di banyak proyek.
                  const headcount = proj === 'Semua'
                    ? manpowerList.length
                    : new Set(projectHistory.filter(p => p.project === proj && p.isActive).map(p => p.manpowerId)).size;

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
                                // Divisi opsional - pilih dari daftar, nggak perlu diketik.
                                // Nilai lama yang nggak ada di daftar tetap ditampilkan.
                                <select
                                  value={metaDraft.divisi}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, divisi: e.target.value }))}
                                  className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                                >
                                  <option value="">- Tidak ada -</option>
                                  {metaDraft.divisi && !DIVISION_OPTIONS.includes(metaDraft.divisi) && <option value={metaDraft.divisi}>{metaDraft.divisi}</option>}
                                  {DIVISION_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                                </select>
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
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <input
                                  type="date"
                                  value={metaDraft.dateStart}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, dateStart: e.target.value }))}
                                  className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              ) : (
                                <span className="text-xs font-mono text-slate-600">{meta.dateStart || <span className="text-slate-300">-</span>}</span>
                              )}
                            </td>
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              {proj === 'Semua' ? (
                                <span className="text-slate-300 text-xs">-</span>
                              ) : isEditingRow ? (
                                <input
                                  type="date"
                                  value={metaDraft.dateEnd}
                                  onChange={(e) => setMetaDraft((d) => ({ ...d, dateEnd: e.target.value }))}
                                  className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              ) : (
                                <span className="text-xs font-mono text-slate-600">{meta.dateEnd || <span className="text-slate-300">-</span>}</span>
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
                                  title="Edit Project Manager, Divisi, Status, & Tanggal"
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

        {/* Info Proyek - PM, Divisi, Status, periode proyek, & jumlah manpower.
            Semua ditarik LANGSUNG dari data master proyek (projectMeta), jadi
            begitu diedit dari sini atau dari halaman list, otomatis ke-update
            di seluruh sistem. */}
        {selectedProject !== 'Semua' && (
          <div className="px-6 py-4 border-b border-slate-100 bg-white">
            {(() => {
              const meta = getProjectMeta(selectedProject as string);
              // Sama kayak fix di list proyek - hitung dari projectHistory
              // (penempatan aktif), bukan manpowerList.project.
              const headcount = new Set(
                projectHistory.filter((p) => p.project === selectedProject && p.isActive).map((p) => p.manpowerId)
              ).size;
              return (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Project Manager</span>
                    <span className="text-xs font-bold text-slate-800 mt-0.5 block">{meta.manager || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Divisi</span>
                    <span className="text-xs font-bold text-slate-800 mt-0.5 block">{meta.divisi || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Status</span>
                    <span className={cn("inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold", STATUS_BADGE_CLASS[meta.status])}>{meta.status}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Periode Proyek</span>
                    <span className="text-xs font-bold text-slate-800 mt-0.5 block font-mono">{meta.dateStart || '-'} &rarr; {meta.dateEnd || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Jumlah Manpower</span>
                    <span className="text-xs font-bold text-blue-700 mt-0.5 block">{headcount} orang</span>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Tim & Penugasan - daftar karyawan yang pernah/sedang ditugaskan ke
            proyek ini, dengan tanggal mulai/selesai PENUGASAN yang bisa diedit
            terpisah dari tanggal proyek. Absensi otomatis cuma nampilin
            karyawan yang tanggalnya nyakup tanggal absensi itu. */}
        {selectedProject !== 'Semua' && (() => {
          const teamEntries = projectHistory
            .filter((p) => p.project === selectedProject)
            .filter((p) => {
              if (!teamSearch) return true;
              const person = manpowerList.find((m) => m.id === p.manpowerId);
              return (person?.name || p.manpowerId).toLowerCase().includes(teamSearch.toLowerCase());
            })
            .sort((a, b) => (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) || b.dateStart.localeCompare(a.dateStart));
          return (
            <div className="px-6 py-4 border-b border-slate-100 bg-white">
              <button
                onClick={() => setShowTeamPanel(!showTeamPanel)}
                className="flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-600" />
                Tim & Penugasan ({teamEntries.length})
              </button>

              {showTeamPanel && (
                <div className="mt-3 space-y-2">
                  <div className="relative max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Cari nama karyawan..."
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">Tanggal Mulai Penugasan</th>
                        <th className="px-3 py-2">Tanggal Selesai Penugasan</th>
                        <th className="px-3 py-2 text-center">Status</th>
                        <th className="px-3 py-2 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamEntries.length === 0 ? (
                        <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-400">Belum ada karyawan yang pernah ditugaskan ke proyek ini.</td></tr>
                      ) : (
                        teamEntries.map((entry) => {
                          const person = manpowerList.find((m) => m.id === entry.manpowerId);
                          const isEditingRow = editingPlacementId === entry.id;
                          return (
                            <tr key={entry.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-3 py-2 text-xs font-bold text-slate-800">{person?.name || entry.manpowerId}</td>
                              <td className="px-3 py-2">
                                {isEditingRow ? (
                                  <input
                                    type="date"
                                    value={placementDraft.dateStart}
                                    onChange={(e) => setPlacementDraft((d) => ({ ...d, dateStart: e.target.value }))}
                                    className="bg-white border border-blue-300 rounded-lg px-2 py-1 text-xs font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-xs font-mono text-slate-600">{entry.dateStart}</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                {isEditingRow ? (
                                  <input
                                    type="date"
                                    value={placementDraft.dateEnd}
                                    onChange={(e) => setPlacementDraft((d) => ({ ...d, dateEnd: e.target.value }))}
                                    className="bg-white border border-blue-300 rounded-lg px-2 py-1 text-xs font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-xs font-mono text-slate-600">{entry.dateEnd || <span className="text-slate-300">- (masih aktif)</span>}</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase",
                                  entry.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                                )}>
                                  {entry.isActive ? 'Aktif' : 'Selesai'}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center">
                                {isEditingRow ? (
                                  <div className="flex items-center justify-center gap-1">
                                    <button onClick={() => saveEditPlacement(entry.id)} className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded transition-colors" title="Simpan">
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button onClick={cancelEditPlacement} className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded transition-colors" title="Batal">
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      onClick={() => startEditPlacement(entry)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold rounded-lg transition-colors"
                                      title="Edit tanggal penugasan"
                                    >
                                      <Pencil className="w-3 h-3" /> Edit
                                    </button>
                                    <button
                                      onClick={() => handleDeletePlacement(entry)}
                                      className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
                                      title="Hapus penugasan ini"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  <span className="text-[9px] text-slate-400 font-medium block px-3 py-2 bg-slate-50/50">
                    Absensi cuma nampilin karyawan pada tanggal yang berada di antara Tanggal Mulai & Selesai Penugasan-nya masing-masing.
                  </span>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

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
        {activeTab === 'gaji' && (
          selectedProject && selectedProject !== 'Semua' ? (
            <ProjectSalaryWidget role={role} project={selectedProject} />
          ) : (
            <p className="text-xs text-slate-400 text-center py-6">Gaji & Posisi diatur per project - pilih satu project dulu.</p>
          )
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