import React, { useState, useEffect } from 'react';
import { 
  Shield, LayoutDashboard, Calendar, Award, Coins, Network, 
  Calculator, ShieldCheck, FileText, UserPlus, BarChart3, Lock, CheckCircle2, AlertCircle,
  Users, AlertTriangle, FileSpreadsheet, Briefcase
} from 'lucide-react';
import { Role } from './types';
import { 
  AttendanceWidget, FeeCalculatorWidget, InsuranceWidget, 
  InvoiceWidget, KpiLeaderboardWidget, RecruitmentWidget, 
  SalaryWidget, SummaryCards, OrgChartWidget, MandaysRecapWidget
} from './components/Widgets';
import { BaseDataManpowerWidget } from './components/BaseDataManpowerWidget';
import { RbacWidget } from './components/RbacWidget';
import { WarningLetterWidget } from './components/WarningLetterWidget';
import { ExportReportWidget } from './components/ExportReportWidget';
import { ProjectModuleWidget } from './components/ProjectModuleWidget';
import { cn } from './lib/utils';

const ROLES: Role[] = [
  'Super Admin', 
  'C-Level / Direksi', 
  'HR & Payroll Mgr', 
  'Project Manager', 
  'Manpower / Staff'
];

interface MenuItem {
  id: string;
  name: string;
  category: 'Operations' | 'Finance & HR' | 'Organization';
  icon: React.ComponentType<{ className?: string }>;
}

const MENU_ITEMS: MenuItem[] = [
  { id: 'm1', name: 'Kegiatan & Absensi', category: 'Operations', icon: Calendar },
  { id: 'm11', name: 'Modul Manpower (Base Data)', category: 'Operations', icon: Users },
  { id: 'm14', name: 'Modul Proyek', category: 'Operations', icon: Briefcase },
  { id: 'm3', name: 'Salary Manpower', category: 'Finance & HR', icon: Coins },
  { id: 'm5', name: 'Proyeksi & Mgt Fee 5%', category: 'Finance & HR', icon: Calculator },
  { id: 'm6', name: 'Kepatuhan & Asuransi', category: 'Finance & HR', icon: ShieldCheck },
  { id: 'm7', name: 'Pelacakan Invoice', category: 'Finance & HR', icon: FileText },
  { id: 'm13', name: 'Master Export Report', category: 'Finance & HR', icon: FileSpreadsheet },
  { id: 'm4', name: 'Jabatan & Org Chart', category: 'Organization', icon: Network },
  { id: 'm10', name: 'RBAC Configurator', category: 'Organization', icon: Shield }
];

const RBAC_MENU_ITEMS = [
  { id: 'm1', name: 'Kegiatan & Absensi', category: 'Operations' },
  { id: 'm11', name: 'Modul Manpower (Base Data)', category: 'Operations' },
  { id: 'm14', name: 'Modul Proyek (Utama)', category: 'Operations' },
  { id: 'm8', name: '   └─ Pelacakan Rekrutmen (Sub)', category: 'Operations' },
  { id: 'm2', name: '   └─ KPI Manpower (Sub)', category: 'Operations' },
  { id: 'm9', name: '   └─ Rekap Mandays & Manpower (Sub)', category: 'Operations' },
  { id: 'm12', name: '   └─ Surat Peringatan (Sub)', category: 'Operations' },
  { id: 'm3', name: 'Salary Manpower', category: 'Finance & HR' },
  { id: 'm5', name: 'Proyeksi & Mgt Fee 5%', category: 'Finance & HR' },
  { id: 'm6', name: 'Kepatuhan & Asuransi', category: 'Finance & HR' },
  { id: 'm7', name: 'Pelacakan Invoice', category: 'Finance & HR' },
  { id: 'm13', name: 'Master Export Report', category: 'Finance & HR' },
  { id: 'm4', name: 'Jabatan & Org Chart', category: 'Organization' },
  { id: 'm10', name: 'RBAC Configurator', category: 'Organization' }
];

// Default RBAC Map matching the matrix perfectly
const DASHBOARD_TOGGLE_ITEMS = [
  { id: 'm1', name: 'Kegiatan & Absensi', icon: Calendar },
  { id: 'm11', name: 'Modul Manpower (Base Data)', icon: Users },
  { id: 'm14', name: 'Modul Proyek (Utama)', icon: Briefcase },
  { id: 'm8', name: '   └─ Pelacakan Rekrutmen', icon: UserPlus },
  { id: 'm2', name: '   └─ KPI Manpower', icon: Award },
  { id: 'm9', name: '   └─ Rekap Mandays & Manpower', icon: BarChart3 },
  { id: 'm12', name: '   └─ Surat Peringatan', icon: AlertTriangle },
  { id: 'm3', name: 'Salary Manpower', icon: Coins },
  { id: 'm5', name: 'Proyeksi & Mgt Fee 5%', icon: Calculator },
  { id: 'm6', name: 'Kepatuhan & Asuransi', icon: ShieldCheck },
  { id: 'm7', name: 'Pelacakan Invoice', icon: FileText },
  { id: 'm13', name: 'Master Export Report', icon: FileSpreadsheet },
  { id: 'm4', name: 'Jabatan & Org Chart', icon: Network },
  { id: 'm10', name: 'RBAC Configurator', icon: Shield }
];

const DEFAULT_MODULE_ACCESS: Record<Role, Record<string, boolean>> = {
  'Super Admin': {
    all: true, m1: true, m11: true, m14: true, m2: true, m3: true, m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  'C-Level / Direksi': {
    all: true, m1: true, m11: true, m14: true, m2: true, m3: true, m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  'HR & Payroll Mgr': {
    all: true, m1: true, m11: true, m14: true, m2: true, m3: true, m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  'Project Manager': {
    all: true, m1: true, m11: true, m14: true, m2: true, m3: false, m4: true, m5: true, m6: false, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  'Manpower / Staff': {
    all: true, m1: true, m11: false, m14: true, m2: true, m3: false, m4: true, m5: false, m6: true, m7: false, m8: false, m9: false, m10: true, m12: true, m13: false
  }
};

import { AppProvider } from './store';

export default function App() {
  const [role, setRole] = useState<Role>('Super Admin');
  const [activeModule, setActiveModule] = useState<string>('all');
  const [showAccessDenied, setShowAccessDenied] = useState<string | null>(null);
  const [rbacSettings, setRbacSettings] = useState<Record<Role, Record<string, boolean>>>(DEFAULT_MODULE_ACCESS);
  const [visibleWidgets, setVisibleWidgets] = useState<string[]>(['m1', 'm11', 'm14', 'm2', 'm8', 'm9', 'm12', 'm3', 'm5', 'm6', 'm7', 'm13', 'm4', 'm10']);
  const [projectActiveTab, setProjectActiveTab] = useState<'rekrutmen' | 'kpi' | 'mandays' | 'sp'>('rekrutmen');

  useEffect(() => {
    if (['m2', 'm8', 'm9', 'm12'].includes(activeModule)) {
      const mapping: Record<string, 'rekrutmen' | 'kpi' | 'mandays' | 'sp'> = {
        'm2': 'kpi',
        'm8': 'rekrutmen',
        'm9': 'mandays',
        'm12': 'sp'
      };
      setProjectActiveTab(mapping[activeModule]);
      setActiveModule('m14');
    }
  }, [activeModule]);

  const hasAccess = (moduleId: string) => {
    if (moduleId === 'all') return true;
    return rbacSettings[role]?.[moduleId] ?? false;
  };

  const handleToggleAccess = (r: Role, moduleId: string) => {
    setRbacSettings(prev => ({
      ...prev,
      [r]: {
        ...prev[r],
        [moduleId]: !prev[r]?.[moduleId]
      }
    }));
  };

  const handleReset = () => {
    setRbacSettings(JSON.parse(JSON.stringify(DEFAULT_MODULE_ACCESS)));
  };

  const handleMenuClick = (moduleId: string) => {
    if (hasAccess(moduleId)) {
      setActiveModule(moduleId);
      setShowAccessDenied(null);
    } else {
      setShowAccessDenied(moduleId);
    }
  };

  // If active role changes and they no longer have access to the selected module, reset to 'all'
  React.useEffect(() => {
    if (activeModule !== 'all' && !hasAccess(activeModule)) {
      setActiveModule('all');
    }
  }, [role]);

  return (
    <AppProvider>
      <div className="flex h-screen overflow-hidden bg-slate-50 font-sans antialiased text-slate-800">
      
      {/* Sidebar navigation */}
      <aside className="w-64 bg-slate-900 text-slate-400 flex flex-col border-r border-slate-800 shadow-xl shrink-0 hidden md:flex">
        <div className="p-5 border-b border-slate-800 flex items-center space-x-3">
          <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center">
            <span className="text-white font-bold text-sm">M</span>
          </div>
          <div>
            <h1 className="text-white font-bold text-sm tracking-tight">MOPFD DASHBOARD</h1>
            <p className="text-[10px] opacity-60 uppercase tracking-widest font-semibold">Version 4.0 Final</p>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 py-4 text-[13px] font-medium overflow-y-auto scrollbar-hide space-y-4">
          <div className="px-4">
            <button
              onClick={() => { setActiveModule('all'); setShowAccessDenied(null); }}
              className={cn(
                "w-full flex items-center px-4 py-2.5 rounded-lg text-left transition-colors",
                activeModule === 'all' 
                  ? "bg-blue-600 text-white font-semibold shadow-sm" 
                  : "text-slate-300 hover:text-white hover:bg-slate-800"
              )}
            >
              <LayoutDashboard className="w-4 h-4 mr-3" />
              Overview Dashboard
            </button>
          </div>

          {(['Operations', 'Finance & HR', 'Organization'] as const).map(cat => (
            <div key={cat} className="space-y-1">
              <div className="px-6 py-1 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                {cat}
              </div>
              <div className="space-y-0.5 px-3">
                {MENU_ITEMS.filter(item => item.category === cat).map(item => {
                  const allowed = hasAccess(item.id);
                  const active = activeModule === item.id;
                  const Icon = item.icon;

                  return (
                    <button
                      key={item.id}
                      onClick={() => handleMenuClick(item.id)}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-all",
                        active 
                          ? "bg-slate-800 text-white font-semibold border-l-4 border-blue-500 rounded-l-none" 
                          : allowed 
                            ? "text-slate-300 hover:text-white hover:bg-slate-800/60" 
                            : "text-slate-600 cursor-not-allowed hover:bg-slate-800/20"
                      )}
                    >
                      <span className="flex items-center">
                        <Icon className="w-4 h-4 mr-3 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {!allowed && <Lock className="w-3 h-3 text-slate-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User profile section matching RBAC */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/45">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-bold font-mono">
              {role.substring(0, 2).toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs text-white font-medium truncate">{role}</p>
              <p className="text-[10px] text-emerald-500 font-mono flex items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
                Authorized
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        
        {/* Header */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 z-10">
          <div className="flex items-center space-x-3 md:space-x-4">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider hidden sm:block">
              {activeModule === 'all' ? 'EXECUTIVE SUMMARY' : MENU_ITEMS.find(m => m.id === activeModule)?.name}
            </span>
            <div className="h-4 w-[1px] bg-slate-200 hidden sm:block"></div>
            <div className="text-xs font-medium text-slate-600 flex items-center">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span> Data Live Update: 14:02 PM
            </div>
          </div>

          {/* Right Header Control: Role switcher */}
          <div className="flex items-center space-x-3">
            <span className="text-xs font-bold text-slate-400 hidden lg:block">ROLE:</span>
            <select 
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold rounded p-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
            >
              {ROLES.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </header>

        {/* Mobile quick tab select */}
        <div className="bg-slate-100 p-2 border-b border-slate-200 flex md:hidden overflow-x-auto space-x-2 shrink-0 scrollbar-hide">
          <button
            onClick={() => { setActiveModule('all'); setShowAccessDenied(null); }}
            className={cn(
              "px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap",
              activeModule === 'all' ? "bg-blue-600 text-white" : "bg-white text-slate-600 border border-slate-200"
            )}
          >
            Dashboard
          </button>
          {MENU_ITEMS.map(item => {
            const allowed = hasAccess(item.id);
            if (!allowed) return null;
            return (
              <button
                key={item.id}
                onClick={() => handleMenuClick(item.id)}
                className={cn(
                  "px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap",
                  activeModule === item.id ? "bg-slate-800 text-white" : "bg-white text-slate-600 border border-slate-200"
                )}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Access denied overlay banner if user tried to click locked module */}
          {showAccessDenied && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start space-x-3 animate-fade-in shrink-0">
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-rose-800">Akses Terbatas (RBAC Restricted)</h4>
                <p className="text-xs text-rose-600 mt-1">
                  Sebagai <strong>{role}</strong>, Anda tidak diizinkan mengakses module ini. Silakan ganti peran Anda di header kanan atas untuk menjelajahi modul finansial.
                </p>
              </div>
            </div>
          )}

          {/* Overview Dashboard view */}
          {activeModule === 'all' && (
            <div className="space-y-6">
              <SummaryCards role={role} />

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm shrink-0">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-800">Tampilkan Modul Dashboard</h3>
                  <button 
                    onClick={() => setVisibleWidgets(['m1', 'm11', 'm14', 'm2', 'm8', 'm9', 'm12', 'm3', 'm5', 'm6', 'm7', 'm13', 'm4', 'm10'])}
                    className="text-xs text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                  >
                    Tampilkan Semua
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DASHBOARD_TOGGLE_ITEMS.filter(m => hasAccess(m.id)).map(item => {
                    const isVisible = visibleWidgets.includes(item.id);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          if (isVisible) {
                            setVisibleWidgets(prev => prev.filter(id => id !== item.id));
                          } else {
                            setVisibleWidgets(prev => [...prev, item.id]);
                          }
                        }}
                        className={cn(
                          "px-3 py-1.5 text-[10px] font-bold rounded-full transition-colors flex items-center gap-1.5 cursor-pointer",
                          isVisible 
                            ? "bg-slate-800 text-white" 
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        )}
                      >
                        <Icon className="w-3 h-3" />
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                {hasAccess('m14') && visibleWidgets.includes('m14') && (
                  <div className="col-span-1 md:col-span-2 lg:col-span-3">
                    <ProjectModuleWidget 
                      role={role} 
                      activeTab={projectActiveTab} 
                      setActiveTab={setProjectActiveTab}
                      rbacSettings={rbacSettings}
                      detailed={false}
                    />
                  </div>
                )}

                {hasAccess('m1') && visibleWidgets.includes('m1') && <AttendanceWidget role={role} />}
                {hasAccess('m11') && visibleWidgets.includes('m11') && <BaseDataManpowerWidget role={role} onNavigate={() => setActiveModule('m11')} />}
                {hasAccess('m2') && visibleWidgets.includes('m2') && (
                  <KpiLeaderboardWidget 
                    role={role} 
                    onNavigate={() => { setActiveModule('m14'); setProjectActiveTab('kpi'); }} 
                  />
                )}
                {hasAccess('m4') && visibleWidgets.includes('m4') && <OrgChartWidget role={role} />}
                
                {hasAccess('m3') && visibleWidgets.includes('m3') && <SalaryWidget role={role} />}
                {hasAccess('m5') && visibleWidgets.includes('m5') && <FeeCalculatorWidget role={role} />}
                
                {hasAccess('m6') && visibleWidgets.includes('m6') && <InsuranceWidget role={role} />}
                {hasAccess('m8') && visibleWidgets.includes('m8') && (
                  <RecruitmentWidget 
                    role={role} 
                    onNavigate={() => { setActiveModule('m14'); setProjectActiveTab('rekrutmen'); }} 
                  />
                )}
                {hasAccess('m9') && visibleWidgets.includes('m9') && (
                  <MandaysRecapWidget 
                    role={role} 
                    onNavigate={() => { setActiveModule('m14'); setProjectActiveTab('mandays'); }} 
                  />
                )}
                {hasAccess('m7') && visibleWidgets.includes('m7') && <InvoiceWidget role={role} />}
                {hasAccess('m12') && visibleWidgets.includes('m12') && (
                  <WarningLetterWidget 
                    role={role} 
                    onNavigate={() => { setActiveModule('m14'); setProjectActiveTab('sp'); }} 
                  />
                )}
                {hasAccess('m13') && visibleWidgets.includes('m13') && <ExportReportWidget role={role} onNavigate={() => setActiveModule('m13')} />}
                
                {hasAccess('m10') && visibleWidgets.includes('m10') && (
                  <RbacWidget 
                    currentRole={role}
                    menuItems={RBAC_MENU_ITEMS}
                    rbacSettings={rbacSettings}
                    onToggleAccess={handleToggleAccess}
                    onReset={handleReset}
                  />
                )}
              </div>
            </div>
          )}

          {/* Selected Single Module View */}
          {activeModule !== 'all' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="flex items-center space-x-2 text-xs text-slate-400 font-semibold mb-2">
                <span className="cursor-pointer hover:text-blue-500" onClick={() => setActiveModule('all')}>Overview</span>
                <span>&gt;</span>
                <span className="text-slate-600">{MENU_ITEMS.find(m => m.id === activeModule)?.name || "Modul Proyek"}</span>
              </div>

              {activeModule === 'm1' && <AttendanceWidget role={role} detailed={true} />}
              {activeModule === 'm11' && <BaseDataManpowerWidget role={role} detailed={true} />}
              {activeModule === 'm14' && (
                <ProjectModuleWidget 
                  role={role} 
                  activeTab={projectActiveTab} 
                  setActiveTab={setProjectActiveTab}
                  rbacSettings={rbacSettings}
                  detailed={true}
                />
              )}
              {activeModule === 'm3' && <SalaryWidget role={role} />}
              {activeModule === 'm5' && <FeeCalculatorWidget role={role} />}
              {activeModule === 'm6' && <InsuranceWidget role={role} />}
              {activeModule === 'm7' && <InvoiceWidget role={role} />}
              {activeModule === 'm4' && <OrgChartWidget role={role} />}
              {activeModule === 'm13' && <ExportReportWidget role={role} detailed={true} />}
              {activeModule === 'm10' && (
                <RbacWidget 
                  currentRole={role}
                  menuItems={RBAC_MENU_ITEMS}
                  rbacSettings={rbacSettings}
                  onToggleAccess={handleToggleAccess}
                  onReset={handleReset}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </AppProvider>
  );
}
