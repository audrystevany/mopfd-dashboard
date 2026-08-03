import React, { useState, useEffect } from 'react';
import { 
  Shield, LayoutDashboard, Calendar, Award, Coins, Network, 
  Calculator, ShieldCheck, FileText, UserPlus, BarChart3, Lock, CheckCircle2, AlertCircle,
  Users, AlertTriangle, FileSpreadsheet, Briefcase, ChevronRight, HelpCircle, User, LogOut, ArrowRight, ClipboardCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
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
import { PaklaringWidget } from './components/PaklaringWidget';
import  DatabaseKaryawanWidget  from './components/DatabaseKaryawanWidget';
import { GajiHarianWidget } from './components/GajiHarianWidget';
import { MandaysPayrollWidget } from './components/ManDaysPayrollWidget';
import { FitToWorkWidget } from './components/FittoWorkWidget';
import { FinanceProjectWidget } from './components/FinanceProjectWidget';
import { EmployeeDetailModal } from './components/EmployeeDetailModal';
import { cn } from './lib/utils';
import { AppProvider, useAppContext } from './store';

const ROLES: Role[] = [
  'Super Admin', 
  'C-Level / Direksi', 
  'HR & Payroll Mgr', 
  'Project Manager', 
  'Manpower / Staff'
];

interface WorkspaceItem {
  id: 'overview' | 'operations' | 'finance' | 'governance' | 'export';
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKSPACES: WorkspaceItem[] = [
  { id: 'overview', name: 'Dashboard Eksekutif', description: 'Ikhtisar ringkas & portal personal', icon: LayoutDashboard },
  { id: 'operations', name: 'Pusat Operasional', description: 'Manpower, absensi, & kelola proyek', icon: Briefcase },
  { id: 'finance', name: 'Modul Finansial', description: 'Salary, fee proyeksi, & invoice', icon: Coins },
  { id: 'governance', name: 'Organisasi & Hak Akses', description: 'Struktur bagan & konfigurasi RBAC', icon: Shield },
  { id: 'export', name: 'Pusat Unduhan', description: 'Ekspor laporan konsolidasian', icon: FileSpreadsheet },
];


const RBAC_MENU_ITEMS = [
  { id: 'm1', name: 'Kegiatan & Absensi', category: 'Operations' },
  { id: 'm16', name: 'Database Karyawan', category: 'Operations' },
  { id: 'm11', name: 'Modul Manpower (Base Data)', category: 'Operations' },
  { id: 'm14', name: 'Modul Proyek (Utama)', category: 'Operations' },
  { id: 'm8', name: '   └─ Pelacakan Rekrutmen (Sub)', category: 'Operations' },
  { id: 'm2', name: '   └─ KPI Manpower (Sub)', category: 'Operations' },
  { id: 'm9', name: '   └─ Rekap Mandays & Manpower (Sub)', category: 'Operations' },
  { id: 'm12', name: '   └─ Surat Peringatan (Sub)', category: 'Operations' },
  { id: 'm15', name: '   └─ Paklaring (Sub)', category: 'Operations' },
  { id: 'm3', name: 'Salary Manpower', category: 'Finance & HR' },
  { id: 'm5', name: 'Proyeksi & Mgt Fee 5%', category: 'Finance & HR' },
  { id: 'm6', name: 'Kepatuhan & Asuransi', category: 'Finance & HR' },
  { id: 'm7', name: 'Pelacakan Invoice', category: 'Finance & HR' },
  { id: 'm13', name: 'Master Export Report', category: 'Finance & HR' },
  { id: 'm4', name: 'Jabatan & Org Chart', category: 'Organization' },
  { id: 'm10', name: 'RBAC Configurator', category: 'Organization' }
];

const DEFAULT_MODULE_ACCESS: Record<Role, Record<string, boolean>> = {
  'Super Admin': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true, m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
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

export default function App() {
  const [role, setRole] = useState<Role>('Super Admin');
  const [activeWorkspace, setActiveWorkspace] = useState<'overview' | 'operations' | 'finance' | 'governance' | 'export'>('overview');
  
  // Tab states inside workspaces
  const [operationsTab, setOperationsTab] = useState<'database-karyawan' | 'attendance' | 'projects' |'paklaring' | 'fit-to-work'>('database-karyawan');
  const [financeTab, setFinanceTab] = useState<'base' | 'salary' | 'projection' | 'compliance' | 'invoice'>('base');
  const [salarySubTab, setSalarySubTab] = useState<'bulanan' | 'harian' | 'mandays-payroll' | 'basis-data'>('bulanan');
  const [governanceTab, setGovernanceTab] = useState<'chart' | 'rbac'>('chart');

  const [rbacSettings, setRbacSettings] = useState<Record<Role, Record<string, boolean>>>(DEFAULT_MODULE_ACCESS);
  const [projectActiveTab, setProjectActiveTab] = useState<'rekrutmen' | 'kpi' | 'mandays' | 'sp' | 'invoice'>('rekrutmen');

  // Container scroll utama - dipakai buat auto scroll ke atas tiap kali pindah
  // workspace/tab/sub-tab, biar nggak "nyangkut" di posisi scroll halaman
  // sebelumnya waktu pindah ke board/tab lain.
  const mainScrollRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeWorkspace, operationsTab, financeTab, salarySubTab, governanceTab, projectActiveTab]);

  // Counter yang naik tiap kali tombol navigasi (workspace/tab/sub-tab) diklik -
  // dipakai sebagai bagian dari `key` motion.div utama, jadi konten di-remount
  // fresh tiap navigasi, TERMASUK pas klik ulang tab yang sudah aktif. Ini yang
  // bikin "Project" (atau tab manapun) selalu balik ke halaman awalnya sendiri,
  // bukan nyangkut di sub-halaman dalam yang terakhir dibuka.
  const [navKey, setNavKey] = React.useState(0);
  const bumpNav = () => setNavKey((k) => k + 1);

  // Unified simulation metrics or notification toast
  const [toast, setToast] = useState<{ text: string; type: 'info' | 'success' | 'warning' } | null>(null);

  const triggerToast = (text: string, type: 'info' | 'success' | 'warning' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  const hasAccess = (moduleId: string) => {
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
    triggerToast(`Akses modul diperbarui untuk ${r}`, 'info');
  };

  const handleReset = () => {
    setRbacSettings(JSON.parse(JSON.stringify(DEFAULT_MODULE_ACCESS)));
    triggerToast('Konfigurasi matriks RBAC dikembalikan ke awal', 'success');
  };

  // Helper names and profiles for simulated roles
  const getSimulatedUser = (currentRole: Role) => {
    switch (currentRole) {
      case 'Super Admin':
        return { name: 'Rayan Syah', avatar: 'RS', title: 'System Administrator & DevOps' };
      case 'C-Level / Direksi':
        return { name: 'Ir. Hermawan Sutisna', avatar: 'HS', title: 'Chief Executive Officer' };
      case 'HR & Payroll Mgr':
        return { name: 'Diana Putiri, M.Psi', avatar: 'DP', title: 'Head of Human Resources' };
      case 'Project Manager':
        return { name: 'Cahyo Utomo', avatar: 'CU', title: 'Site Operations Manager' };
      case 'Manpower / Staff':
        return { name: 'Ahmad Subarjo', avatar: 'AS', title: 'Teknisi Lapangan (Site Alpha)' };
    }
  };

  const activeUser = getSimulatedUser(role);

  // Auto adjusting workspace when changing role if active subtab is locked
  useEffect(() => {
    if (activeWorkspace === 'operations') {
      // (tidak ada lagi tab 'base' di sini - sudah dipindah ke Finance)
    } else if (activeWorkspace === 'finance') {
      const allowedFinanceTabs = [
        { id: 'base' as const, mid: 'm11' },
        { id: 'salary' as const, mid: 'm3' },
        { id: 'projection' as const, mid: 'm5' },
        { id: 'compliance' as const, mid: 'm6' },
        { id: 'invoice' as const, mid: 'm7' }
      ].filter(t => hasAccess(t.mid));

      const currentMid = financeTab === 'base' ? 'm11' : financeTab === 'salary' ? 'm3' : financeTab === 'projection' ? 'm5' : financeTab === 'compliance' ? 'm6' : 'm7';
      if (allowedFinanceTabs.length > 0 && !hasAccess(currentMid)) {
        setFinanceTab(allowedFinanceTabs[0].id);
      }
    }
  }, [role, activeWorkspace]);

  // Shield lock render component
  const renderRbacShield = (moduleName: string, requiredRoleDescription: string) => (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-slate-200/80 p-8 max-w-lg mx-auto text-center shadow-lg my-12"
    >
      <div className="w-16 h-16 bg-rose-50 border border-rose-100 rounded-full flex items-center justify-center mx-auto mb-6 text-rose-500">
        <Lock className="w-8 h-8" />
      </div>
      <h3 className="text-lg font-bold text-slate-800 tracking-tight">Akses Terbatas: {moduleName}</h3>
      <p className="text-sm text-slate-500 mt-2 leading-relaxed">
        Sistem Keamanan Kepegawaian (RBAC) mendeteksi bahwa akun Anda saat ini (<span className="font-semibold text-slate-800">{role}</span>) tidak memiliki otorisasi penuh untuk melihat data rahasia ini.
      </p>
      
      <div className="bg-slate-50 rounded-xl p-4 mt-6 text-left border border-slate-100">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Mengapa saya melihat ini?</h4>
        <p className="text-xs text-slate-500 leading-relaxed">
          {requiredRoleDescription}
        </p>
      </div>

      <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row justify-center items-center gap-3">
        <p className="text-xs text-slate-400 font-medium">Uji simulasi dengan mengganti peran di kanan atas:</p>
        <select 
          value={role}
          onChange={(e) => {
            setRole(e.target.value as Role);
            triggerToast(`Beralih ke peran: ${e.target.value}`, 'success');
          }}
          className="bg-blue-600 border-0 text-white text-xs font-bold rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-300 focus:outline-none cursor-pointer hover:bg-blue-700 transition-all shadow-sm"
        >
          {ROLES.map(r => (
            <option key={r} value={r} className="text-slate-800 bg-white">{r}</option>
          ))}
        </select>
      </div>
    </motion.div>
  );

  return (
    <AppProvider>
      <div className="flex h-screen overflow-hidden bg-slate-50/60 font-sans antialiased text-slate-800">
        
        {/* Toast Notification Container */}
        <AnimatePresence>
          {toast && (
            <motion.div 
              initial={{ opacity: 0, y: -50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full shadow-xl border bg-slate-900 border-slate-800 text-white text-xs font-semibold"
            >
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
              {toast.type === 'info' && <Shield className="w-4 h-4 text-blue-400 shrink-0" />}
              <span>{toast.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Brand New Modern Navigation Sidebar */}
        <aside className="w-68 bg-slate-950 text-slate-400 flex flex-col border-r border-slate-800/20 shadow-2xl shrink-0 hidden md:flex relative z-20">
          
          {/* Logo Brand Header */}
          <div className="p-6 border-b border-slate-900 flex items-center space-x-3 bg-slate-950/80">
            <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-indigo-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
              <ShieldCheck className="text-white w-5 h-5" />
            </div>
            <div>
              <h1 className="text-white font-black text-sm tracking-tight leading-none flex items-center">
                MOPFD <span className="ml-1 text-[9px] font-bold bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded border border-blue-500/30">V5.0</span>
              </h1>
              <p className="text-[10px] text-slate-500 font-medium tracking-wide mt-1 uppercase">Horizon Workspace</p>
            </div>
          </div>

          {/* Unified Perspective List */}
          <div className="flex-1 px-4 py-6 overflow-y-auto space-y-7 scrollbar-hide">
            <div className="space-y-1">
              <span className="px-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-3">PERSPEKTIF UTAMA</span>
              
              {WORKSPACES.map(ws => {
                const Icon = ws.icon;
                const active = activeWorkspace === ws.id;
                
                return (
                  <button
                    key={ws.id}
                    onClick={() => {
                      bumpNav();
                      setActiveWorkspace(ws.id);
                      triggerToast(`Membuka perspektif: ${ws.name}`, 'info');
                    }}
                    className={cn(
                      "w-full flex items-start p-3 rounded-xl text-left transition-all relative group",
                      active 
                        ? "bg-slate-900 text-white shadow-inner border border-slate-800/60" 
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 mr-3 mt-0.5 shrink-0", active ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300")} />
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold tracking-tight">{ws.name}</p>
                      <p className="text-[10px] text-slate-500 font-normal truncate mt-0.5 leading-none">{ws.description}</p>
                    </div>
                    {active && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-blue-500 shadow-lg shadow-blue-400"></span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Helper Reference */}
            <div className="bg-slate-900/45 rounded-2xl p-4 border border-slate-900 text-left">
              <div className="flex items-center space-x-2 text-slate-300 text-xs font-bold mb-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
                <span>Simulasi Alur</span>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Ubah peran Anda kapan saja di bar atas untuk meneliti perubahan skenario data finansial & pembatasan operasional.
              </p>
            </div>
          </div>

          {/* User Account Context Card */}
          <div className="p-4 border-t border-slate-900 bg-slate-950/90 flex flex-col gap-2">
            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800/40 flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-700 border border-slate-600/30 flex items-center justify-center text-xs font-bold text-slate-200 font-mono shadow-sm shrink-0">
                {activeUser.avatar}
              </div>
              <div className="overflow-hidden">
                <p className="text-xs text-white font-bold truncate leading-snug">{activeUser.name}</p>
                <p className="text-[10px] text-slate-500 font-medium truncate leading-none mt-1">{role}</p>
              </div>
            </div>
            
            <div className="flex items-center justify-between px-1 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
              <span className="flex items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
                Sesi Aman
              </span>
              <span className="font-mono">IDR - LIVE</span>
            </div>
          </div>
        </aside>

        {/* Main Work Content Area */}
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          
          {/* Universal Header */}
          <header className="h-16 bg-white border-b border-slate-200/80 flex items-center justify-between px-6 shrink-0 z-10 shadow-sm shadow-slate-100/50">
            <div className="flex items-center space-x-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  MOPFD HORIZON
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  {WORKSPACES.find(w => w.id === activeWorkspace)?.name}
                </span>
              </div>
            </div>

            {/* Simulated Live Time & Active Switchers */}
            <div className="flex items-center space-x-4">
              <div className="hidden lg:flex flex-col items-end mr-2">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider">STATUS AKSES</span>
                <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded mt-0.5">
                  RBAC PROTECTED
                </span>
              </div>

              {/* Persona Switcher Selector */}
              <div className="flex items-center gap-2 bg-slate-100/80 hover:bg-slate-100 p-1.5 rounded-xl border border-slate-200/60 transition-all">
                <User className="w-3.5 h-3.5 text-slate-500 ml-1.5" />
                <span className="text-xs font-semibold text-slate-500 hidden md:inline">LIHAT SEBAGAI:</span>
                <select 
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value as Role);
                    triggerToast(`Beralih simulasi ke: ${e.target.value}`, 'success');
                  }}
                  className="bg-white border border-slate-200 text-slate-800 text-xs font-bold rounded-lg p-1 px-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer shadow-xs"
                >
                  {ROLES.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            </div>
          </header>

          {/* Quick Mobile Navigation Bar */}
          <div className="bg-slate-100 border-b border-slate-200 flex md:hidden overflow-x-auto space-x-1 p-2 shrink-0 scrollbar-hide">
            {WORKSPACES.map(ws => {
              const active = activeWorkspace === ws.id;
              return (
                <button
                  key={ws.id}
                  onClick={() => { bumpNav(); setActiveWorkspace(ws.id); }}
                  className={cn(
                    "px-3.5 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer",
                    active ? "bg-slate-900 text-white shadow-md" : "bg-white text-slate-600 border border-slate-200"
                  )}
                >
                  <ws.icon className="w-3.5 h-3.5" />
                  {ws.name}
                </button>
              );
            })}
          </div>

          {/* Content Scroll Viewport */}
          <main ref={mainScrollRef} className="flex-1 overflow-y-auto p-6 md:p-8 space-y-8 bg-slate-50/50">
            
            {/* Perspective View Content Switcher */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeWorkspace}-${role}-${navKey}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="space-y-8"
              >
                
                {/* PERSPECTIVE: 1. EXECUTIVE COCKPIT (DASHBOARD) */}
                {activeWorkspace === 'overview' && (
                  <div className="space-y-8">
                    
                    {/* CUSTOM ROLE-TAILORED GREETING BANNERS (Anti-AI Slop, Human-Centric Layout) */}
                    <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-6 md:p-8 shadow-xl relative overflow-hidden border border-slate-800">
                      <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl -mr-20 -mt-20"></div>
                      <div className="absolute bottom-0 right-1/3 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl"></div>
                      
                      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-[10px] bg-blue-500/25 text-blue-300 font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border border-blue-500/20">
                              Otoritas: {role}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                          </div>
                          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">
                            Selamat Datang Kembali, {activeUser.name}!
                          </h2>
                          <p className="text-xs text-slate-300 mt-1.5 max-w-xl font-normal leading-relaxed">
                            {activeUser.title} • Dashboard ini secara dinamis mengkoneksikan modul operasional proyek dengan kepatuhan anggaran dalam satu kesatuan workspace terpadu.
                          </p>
                        </div>
                        
                        <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/10 shrink-0 text-left min-w-[180px]">
                          <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest block">Lokasi Site Saat Ini</span>
                          <span className="text-sm font-bold text-white tracking-tight mt-1 block">Indonesia (Konsolidasi)</span>
                          <span className="text-[10px] text-emerald-400 font-mono mt-1.5 flex items-center">
                            <ClipboardCheck className="w-3.5 h-3.5 mr-1" />
                            Data Terverifikasi
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* ROLE-BASED TAILORED EXPERIENCE IN Dashboard VIEW */}
                    {role === 'Manpower / Staff' ? (
                      /* PORTAL MANDIRI KARYAWAN (Employee Self Service) */
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        
                        {/* Attendance Punch status */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between mb-4">
                              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">LOG PRESENSI HARI INI</span>
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full">
                                Sukses Masuk
                              </span>
                            </div>
                            <div className="text-3xl font-black text-slate-800 font-mono tracking-tight">07:45 AM</div>
                            <p className="text-xs text-slate-500 mt-2">
                              Presensi otomatis terdaftar via geofence Site Alpha.
                            </p>
                          </div>
                          
                          <div className="border-t border-slate-100 pt-4 mt-6">
                            <div className="flex justify-between items-center text-xs text-slate-500">
                              <span>Sisa Cuti Tahunan:</span>
                              <span className="font-bold text-slate-800 font-mono">12 Hari Kerja</span>
                            </div>
                          </div>
                        </div>

                        {/* Performance score */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between mb-4">
                              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">KPI & CAPAIAN ANDA</span>
                              <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full">
                                Grade A+
                              </span>
                            </div>
                            <div className="text-4xl font-black text-blue-600 font-mono tracking-tight">98.0 / <span className="text-slate-400 text-lg">100</span></div>
                            <p className="text-xs text-slate-500 mt-2">
                              Pencapaian luar biasa! Menempati peringkat teratas di Site Alpha minggu ini.
                            </p>
                          </div>
                          
                          <div className="border-t border-slate-100 pt-4 mt-6">
                            <button 
                              onClick={() => { bumpNav(); setActiveWorkspace('operations'); setOperationsTab('projects'); setProjectActiveTab('kpi'); }}
                              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center cursor-pointer gap-1"
                            >
                              Lihat detail KPI & Leaderboard <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Personal Compliance/BPJS status */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between mb-4">
                              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">KEPATUHAN ASURANSI & K3</span>
                              <span className="text-[10px] font-bold bg-violet-50 text-violet-700 px-2.5 py-0.5 rounded-full">
                                Kepatuhan 100%
                              </span>
                            </div>
                            
                            <div className="space-y-2 mt-2">
                              <div className="flex items-center text-xs text-slate-700 gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                <span>BPJS Ketenagakerjaan Aktif</span>
                              </div>
                              <div className="flex items-center text-xs text-slate-700 gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                <span>BPJS Kesehatan Aktif</span>
                              </div>
                              <div className="flex items-center text-xs text-slate-700 gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                <span>Sertifikasi K3 Umum Terdaftar</span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="border-t border-slate-100 pt-4 mt-6 flex justify-between items-center">
                            <span className="text-[10px] text-slate-400">Terakhir audit: Kemarin</span>
                            <span className="text-[10px] font-bold text-emerald-600">Sertifikat Valid</span>
                          </div>
                        </div>

                        {/* Warnings letter attention banner */}
                        <div className="col-span-1 lg:col-span-3 bg-rose-50 border border-rose-100 rounded-2xl p-6 flex items-start space-x-4">
                          <AlertTriangle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
                          <div>
                            <h4 className="text-sm font-bold text-rose-900">Perhatian Kepatuhan & Disiplin</h4>
                            <p className="text-xs text-rose-700 mt-1 leading-relaxed">
                              Sistem mencatat Anda memiliki 1 Surat Peringatan Aktif yang telah kedaluwarsa masa tindak lanjutnya (Masa evaluasi 6 bulan). Silakan hubungi pengawas lapangan Anda untuk proses penandatanganan pemutihan status atau perbaikan absensi mingguan.
                            </p>
                            <button 
                              onClick={() => { bumpNav(); setActiveWorkspace('operations'); setOperationsTab('projects'); setProjectActiveTab('sp'); }}
                              className="mt-3 text-xs font-bold text-rose-900 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              Buka Dokumen Formal Peringatan <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* EXECUTIVE SUMMARY BOARD FOR ADMINS / DIREKSI / HRD / PM */
                      <div className="space-y-8">
                        <SummaryCards 
                        role={role} 
                        onNavigate={() => {
                          bumpNav();
                          setActiveWorkspace('operations');
                          setOperationsTab('database-karyawan')
                        }}
                        onNavigateMandays={() => {
                          bumpNav();
                          setActiveWorkspace('operations');
                          setOperationsTab('projects');
                          setProjectActiveTab('mandays');
                        }}
                      />

                        {/* Combined Operations vs Finance High-Impact Dashboard Card */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                          
                          {/* Financial Budgets (Restricted) */}
                          <div className="col-span-1 lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-6">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                              <div>
                                <h3 className="text-sm font-bold text-slate-800">Proyeksi Anggaran & Realisasi Payroll</h3>
                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">KONSOLIDASI SELURUH SITE LOKASI</p>
                              </div>
                              {hasAccess('m3') ? (
                                <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">
                                  Gaji Terbayar Lancar
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold bg-rose-50 text-rose-700 px-2.5 py-1 rounded-full flex items-center gap-1">
                                  <Lock className="w-3 h-3" /> Akses Terkunci
                                </span>
                              )}
                            </div>

                            {hasAccess('m3') ? (
                              <div className="space-y-6">
                                <SalaryWidget role={role} />
                                <p className="text-[11px] text-slate-400 leading-relaxed italic mt-2">
                                  *Grafik di atas membandingkan alokasi anggaran (budget) HRD yang disetujui Direksi dengan realisasi gaji pokok + jam lembur yang dibayarkan ke manpower di lapangan.
                                </p>
                              </div>
                            ) : (
                              <div className="py-8 text-center bg-slate-50 rounded-xl border border-slate-100">
                                <Lock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                <h4 className="text-xs font-bold text-slate-700">Tampilan Keuangan Terkunci</h4>
                                <p className="text-[10px] text-slate-400 mt-1 max-w-xs mx-auto">
                                  Hanya Direksi, HR & Payroll Manager, atau Super Admin yang dapat melihat proyeksi grafik keuangan.
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Quick Action Hub & Important System Tasks */}
                          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between">
                            <div>
                              <div className="border-b border-slate-100 pb-4 mb-4">
                                <h3 className="text-sm font-bold text-slate-800">Pusat Navigasi Pintar</h3>
                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">ALUR KERJA DIREKOMENDASIKAN</p>
                              </div>

                              <div className="space-y-3">
                                <button 
                                  onClick={() => { bumpNav(); setActiveWorkspace('finance'); setFinanceTab('salary'); setSalarySubTab('basis-data'); }}
                                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-all text-left border border-slate-100 group"
                                >
                                  <div>
                                    <span className="text-xs font-bold text-slate-800 block">Kelola Basis Data Manpower</span>
                                    <span className="text-[10px] text-slate-400 block mt-0.5">Tambah tenaga kerja baru ke database</span>
                                  </div>
                                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-800 transition-colors" />
                                </button>

                                <button 
                                  onClick={() => { bumpNav(); setActiveWorkspace('operations'); setOperationsTab('projects'); setProjectActiveTab('rekrutmen'); }}
                                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-all text-left border border-slate-100 group"
                                >
                                  <div>
                                    <span className="text-xs font-bold text-slate-800 block">Proses Sourcing Rekrutmen</span>
                                    <span className="text-[10px] text-slate-400 block mt-0.5">Cek target pemenuhan karyawan baru</span>
                                  </div>
                                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-800 transition-colors" />
                                </button>

                                <button 
                                  onClick={() => { bumpNav(); setActiveWorkspace('governance'); setGovernanceTab('rbac'); }}
                                  className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-all text-left border border-slate-100 group"
                                >
                                  <div>
                                    <span className="text-xs font-bold text-slate-800 block">Modifikasi Matriks RBAC</span>
                                    <span className="text-[10px] text-slate-400 block mt-0.5">Atur hak akses menu untuk setiap role</span>
                                  </div>
                                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-800 transition-colors" />
                                </button>
                              </div>
                            </div>

                            <div className="border-t border-slate-100 pt-4 mt-6">
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Verifikasi Audit K3</span>
                              <div className="flex items-center gap-2 mt-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                <span className="text-xs font-bold text-slate-700">BPJS & Asuransi Site Aktif</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Attendance snapshot widget */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                            <div>
                              <h3 className="text-sm font-bold text-slate-800">Status Kehadiran & Absensi Hari Ini</h3>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">DIREKAP SECARA KONSOLIDASI</p>
                            </div>
                            <button
                              onClick={() => { bumpNav(); setActiveWorkspace('operations'); setOperationsTab('attendance'); }}
                              className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                            >
                              Lihat Log Detail
                            </button>
                          </div>
                          <AttendanceWidget role={role} />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* PERSPECTIVE: 2. PUSAT OPERASIONAL (OPERATIONS WORKSPACE) */}
                {activeWorkspace === 'operations' && (
                  <div className="space-y-6">
                    
                    {/* Inner workspace subtabs */}
                    <div className="flex border-b border-slate-200/80 gap-6 overflow-x-auto scrollbar-hide">

                    {hasAccess('m14') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('projects'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'projects' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🚀 Project
                        </button>
                      )}

                    {hasAccess('m16') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('database-karyawan'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'database-karyawan' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🧑 Database Karyawan
                        </button>
                      )}
          
                      {hasAccess('m1') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('attendance'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'attendance' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          📅 Log Kegiatan & Absensi Harian
                        </button>
                      )}

                      {hasAccess('m14') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('paklaring'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'paklaring' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          📄 Paklaring
                        </button>
                      )}

                      {hasAccess('m1') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('fit-to-work'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'fit-to-work' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🩺 Fit to Work
                        </button>
                      )}

                    </div>

                    {/* Rendering the appropriate component based on selected Tab */}
                    
                    {operationsTab === 'database-karyawan' && (
                      <div>
                        {hasAccess('m16') ? (
                          <DatabaseKaryawanWidget/>
                        ) : (
                          renderRbacShield('Database Karyawan', 'Akses modul Database Karyawan dibatasi sesuai hak akses.')
                        )}
                      </div>
                    )}

                    {operationsTab === 'attendance' && (
                      <div>
                        {hasAccess('m1') ? (
                          <AttendanceWidget role={role} detailed={true} />
                        ) : (
                          renderRbacShield('Log Kegiatan & Absensi', 'Gagal memuat log presensi karena peran Anda dibatasi.')
                        )}
                      </div>
                    )}

                    {operationsTab === 'projects' && (
                      <div>
                        {hasAccess('m14') ? (
                          <ProjectModuleWidget 
                            role={role} 
                            activeTab={projectActiveTab} 
                            setActiveTab={setProjectActiveTab}
                            rbacSettings={rbacSettings}
                            detailed={true}
                          />
                        ) : (
                          renderRbacShield('Modul Utama Proyek', 'Anda tidak memiliki hak otorisasi untuk melihat monitoring proyek aktif.')
                        )}
                      </div>
                    )}

                    {operationsTab === 'paklaring' && (
                      hasAccess('m15') ? (
                        <PaklaringWidget role={role} />
                      ) : (
                        renderRbacShield(
                          'Paklaring',
                          'Anda tidak memiliki hak akses untuk modul Paklaring.'
                        )
                      )
                    )}

                    {operationsTab === 'fit-to-work' && (
                      <div>
                        {hasAccess('m1') ? (
                          <FitToWorkWidget role={role} />
                        ) : (
                          renderRbacShield('Fit to Work', 'Anda tidak memiliki hak akses untuk modul Fit to Work.')
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* PERSPECTIVE: 3. MODUL FINANSIAL (FINANCIAL & PAYROLL HUB) */}
                {activeWorkspace === 'finance' && (
                  <div className="space-y-6">
                    
                    {/* Inner workspace subtabs */}
                    <div className="flex border-b border-slate-200/80 gap-6 overflow-x-auto scrollbar-hide">
                      {hasAccess('m11') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('base'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'base' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          💼 Finance Project
                        </button>
                      )}

                      {hasAccess('m3') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('salary'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'salary' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          💵 Gaji & Payroll Budgets
                        </button>
                      )}

                      {hasAccess('m5') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('projection'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'projection' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          📈 Proyeksi & Management Fee 5%
                        </button>
                      )}

                      {hasAccess('m6') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('compliance'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'compliance' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🛡️ Kepatuhan & Asuransi (BPJS)
                        </button>
                      )}

                      {hasAccess('m7') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('invoice'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'invoice' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🧾 Pelacakan Invoice Klien
                        </button>
                      )}
                    </div>

                    {/* Rendering the appropriate finance component */}
                    {financeTab === 'base' && (
                      <div>
                        {hasAccess('m11') ? (
                          <FinanceProjectWidget role={role} />
                        ) : (
                          renderRbacShield('Finance Project', 'Akses modul Finance Project (Invoice, Proyeksi & Management Fee) dibatasi hanya untuk level Direktur, HR, dan Super Admin guna menjamin kerahasiaan keuangan.')
                        )}
                      </div>
                    )}

                    {financeTab === 'salary' && (
                      <div>
                        {hasAccess('m3') ? (
                          <div className="space-y-4">
                            <div className="flex items-center bg-slate-100 rounded-lg p-1 w-fit">
                              <button
                                onClick={() => { bumpNav(); setSalarySubTab('bulanan'); }}
                                className={cn(
                                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                                  salarySubTab === 'bulanan' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                )}
                              >
                                Gaji Bulanan
                              </button>
                              <button
                                onClick={() => { bumpNav(); setSalarySubTab('harian'); }}
                                className={cn(
                                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                                  salarySubTab === 'harian' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                )}
                              >
                                Gaji Harian & Kasbon
                              </button>
                              <button
                                onClick={() => { bumpNav(); setSalarySubTab('mandays-payroll'); }}
                                className={cn(
                                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                                  salarySubTab === 'mandays-payroll' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                )}
                              >
                                📊 Rekap Mandays & Payroll
                              </button>
                              <button
                                onClick={() => { bumpNav(); setSalarySubTab('basis-data'); }}
                                className={cn(
                                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                                  salarySubTab === 'basis-data' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                )}
                              >
                                💵 Basis Data Payroll
                              </button>
                            </div>

                            {salarySubTab === 'bulanan' ? (
                              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
                                <h3 className="text-base font-bold text-slate-800 tracking-tight mb-2">Manajemen Budget & Penggajian (Payroll)</h3>
                                <p className="text-xs text-slate-500 mb-6">
                                  Halaman ini menampilkan grafik perbandingan pengeluaran upah aktual (termasuk overtime yang terekap otomatis dari absensi harian) vs budget operasional awal yang dialokasikan oleh Direksi.
                                </p>
                                <SalaryWidget role={role} />
                              </div>
                            ) : salarySubTab === 'harian' ? (
                              <GajiHarianWidget role={role} />
                            ) : salarySubTab === 'mandays-payroll' ? (
                              <MandaysPayrollWidget role={role} />
                            ) : (
                              <BaseDataManpowerWidget role={role} detailed={true} />
                            )}
                          </div>
                        ) : (
                          renderRbacShield('Salary Manpower', 'Akses modul penggajian dan pembukuan detail ditutup untuk peran saat ini guna alasan kerahasiaan keuangan.')
                        )}
                      </div>
                    )}

                    {financeTab === 'projection' && (
                      <div>
                        {hasAccess('m5') ? (
                          <FeeCalculatorWidget role={role} />
                        ) : (
                          renderRbacShield('Proyeksi & Management Fee 5%', 'Modul perhitungan kalkulator margin fee ini hanya diperuntukkan bagi level manajer ke atas.')
                        )}
                      </div>
                    )}

                    {financeTab === 'compliance' && (
                      <div>
                        {hasAccess('m6') ? (
                          <InsuranceWidget role={role} />
                        ) : (
                          renderRbacShield('Kepatuhan & Asuransi BPJS', 'Gagal memuat modul kepatuhan asuransi karena lisensi akses peran Anda terbatas.')
                        )}
                      </div>
                    )}

                    {financeTab === 'invoice' && (
                      <div>
                        {hasAccess('m7') ? (
                          <InvoiceWidget role={role} />
                        ) : (
                          renderRbacShield('Pelacakan Invoice Klien', 'Invoicing dan penagihan komersial hanya dapat dikelola oleh level HR/Finance Mgr dan C-Level.')
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* PERSPECTIVE: 4. STRUKTUR & RBAC MATRIX (GOVERNANCE DESK) */}
                {activeWorkspace === 'governance' && (
                  <div className="space-y-6">
                    
                    {/* Inner workspace subtabs */}
                    <div className="flex border-b border-slate-200/80 gap-6 overflow-x-auto scrollbar-hide">
                      {hasAccess('m4') && (
                        <button
                          onClick={() => { bumpNav(); setGovernanceTab('chart'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            governanceTab === 'chart' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🌳 Struktur Bagan & Jabatan
                        </button>
                      )}

                      {hasAccess('m10') && (
                        <button
                          onClick={() => { bumpNav(); setGovernanceTab('rbac'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            governanceTab === 'rbac' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                          🔑 Konfigurator Matriks RBAC
                        </button>
                      )}
                    </div>

                    {/* Rendering appropriate governance component */}
                    {governanceTab === 'chart' && (
                      <div>
                        {hasAccess('m4') ? (
                          <OrgChartWidget role={role} />
                        ) : (
                          renderRbacShield('Bagan Organisasi', 'Modul peninjauan struktur jabatan dibatasi untuk Anda.')
                        )}
                      </div>
                    )}

                    {governanceTab === 'rbac' && (
                      <div>
                        {hasAccess('m10') ? (
                          <RbacWidget 
                            currentRole={role}
                            menuItems={RBAC_MENU_ITEMS}
                            rbacSettings={rbacSettings}
                            onToggleAccess={handleToggleAccess}
                            onReset={handleReset}
                          />
                        ) : (
                          renderRbacShield('Konfigurator Matriks RBAC', 'Konfigurator Matriks Otoritas Keamanan (RBAC Configurator) dilindungi secara ketat. Hanya Super Admin dan CEO yang diizinkan memodifikasi matriks hak akses sistem ini.')
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* PERSPECTIVE: 5. EXPORT CENTER (CONSOLIDATED DOWNLOADS) */}
                {activeWorkspace === 'export' && (
                  <div>
                    {hasAccess('m13') ? (
                      <ExportReportWidget role={role} detailed={true} />
                    ) : (
                      renderRbacShield('Pusat Unduhan & Export', 'Ekspor laporan konsolidasian berskala besar dilindungi. Peran Anda saat ini tidak memiliki izin untuk mengunduh arsip spreadsheet.')
                    )}
                  </div>
                )}

              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Modal Detail Karyawan - global, bisa dipicu dari widget manapun lewat
          setEmployeeDetailTarget(nama/id) di context */}
      <EmployeeDetailModal />
    </AppProvider>
  );
}