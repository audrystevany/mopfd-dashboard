import React from 'react';
import { 
  Award, BarChart3, AlertTriangle, Briefcase, UserPlus, MapPin
} from 'lucide-react';
import { 
  KpiLeaderboardWidget, RecruitmentWidget, MandaysRecapWidget 
} from './Widgets';
import { WarningLetterWidget } from './WarningLetterWidget';
import { Role } from '../types';
import { cn } from '../lib/utils';
import { useAppContext } from '../store';

interface ProjectModuleWidgetProps {
  role: Role;
  activeTab: 'rekrutmen' | 'kpi' | 'mandays' | 'sp';
  setActiveTab: (tab: 'rekrutmen' | 'kpi' | 'mandays' | 'sp') => void;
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
  const { manpowerList } = useAppContext();
  // Default to null, so it shows the project selection menu first
  const [selectedProject, setSelectedProject] = React.useState<string | null>(null);

  // Compute available projects dynamically from the store
  const availableProjects = React.useMemo(() => {
    const projects = Array.from(new Set(manpowerList.map(m => m.project))).filter(Boolean);
    return ['Semua', ...projects];
  }, [manpowerList]);
  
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
      </div>
    </div>
  );
}
