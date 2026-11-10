import React, { useState, useEffect } from 'react';
import { 
  Shield, LayoutDashboard, Calendar, Award, Coins, Network, 
  Calculator, ShieldCheck, FileText, UserPlus, BarChart3, Lock, CheckCircle2, AlertCircle,
  Users, AlertTriangle, FileSpreadsheet, Briefcase, ChevronRight, HelpCircle, User, LogOut, ArrowRight, ClipboardCheck, Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Role } from './types';
import { 
  AttendanceWidget, InsuranceWidget, 
  InvoiceWidget, KpiLeaderboardWidget, RecruitmentWidget, 
  SalaryWidget, SummaryCards, OrgChartWidget, MandaysRecapWidget
} from './components/Widgets';
import { BaseDataManpowerWidget } from './components/BaseDataManpowerWidget';
import { RbacWidget } from './components/RbacWidget';
import { UserManagementWidget } from './components/UserManagementWidget';
import { MandaysStatusWidget } from './components/MandaysStatusWidget';
import { WarningLetterWidget } from './components/WarningLetterWidget';
import { ExportReportWidget } from './components/ExportReportWidget';
import { ProjectModuleWidget } from './components/ProjectModuleWidget';
import { PaklaringWidget } from './components/PaklaringWidget';
import  DatabaseKaryawanWidget  from './components/DatabaseKaryawanWidget';
import { GajiHarianWidget } from './components/GajiHarianWidget';
import { MandaysPayrollWidget } from './components/ManDaysPayrollWidget';
import { FitToWorkWidget } from './components/FittoWorkWidget';
import { CertificationWidget } from './components/CertificationWidget';
import { FinanceProjectWidget } from './components/FinanceProjectWidget';
import { QuotationWidget } from './components/QuotationWidget';
import { FeeCalculatorWidget } from './components/FeeCalculatorWidget';
import { SanctionWidget } from './components/SanctionWidget';
import { EmployeeDetailModal } from './components/EmployeeDetailModal';
import { cn } from './lib/utils';
import { api } from './lib/api';
import { AppProvider, useAppContext } from './store';
import { ToastProvider, useToast } from './context/ToastContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import Login from './pages/login';
import { ProfileSettingsModal, AuthUser } from './components/ProfileSettingsModal';
import { useConfirm, ConfirmProvider } from './context/ConfirmContext';

const ROLES: Role[] = [
  'Super Admin', 
  'Admin', 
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
  // Super Admin: akses penuh, termasuk m10 (Konfigurator RBAC & Manajemen Pengguna)
  'Super Admin': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: true, m12: true, m13: true
  },
  // Admin: boleh lihat & ubah SEMUA data operasional, TAPI m10 dimatikan -
  // tidak bisa menyentuh RBAC maupun menyetujui/memverifikasi akun.
  'Admin': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: false, m12: true, m13: true
  },
  // Peran di bawah ini BACA-SAJA. Modul mana yang boleh mereka lihat diatur
  // sendiri oleh Super Admin lewat Konfigurator RBAC - nilai di bawah cuma
  // titik awal yang wajar, bukan patokan mati.
  'HR & Payroll Mgr': {
    all: true, m1: true, m16: true, m11: true, m14: true, m15: true, m2: true, m3: true,
    m4: true, m5: true, m6: true, m7: true, m8: true, m9: true, m10: false, m12: true, m13: true
  },
  'Project Manager': {
    all: true, m1: true, m16: false, m11: true, m14: true, m15: false, m2: true, m3: false,
    m4: true, m5: false, m6: false, m7: false, m8: true, m9: true, m10: false, m12: true, m13: false
  },
  'Manpower / Staff': {
    all: true, m1: true, m16: false, m11: false, m14: true, m15: false, m2: true, m3: false,
    m4: true, m5: false, m6: true, m7: false, m8: false, m9: false, m10: false, m12: true, m13: false
  }
};

function AppInner({ authUser, setAuthUser }: { authUser: AuthUser | null; setAuthUser: (u: AuthUser) => void }) {
  // Role AKTIF = role akun yang login. Super Admin boleh "Lihat sebagai" role
  // lain buat nguji tampilan; role lain nggak punya pilihan itu sama sekali.
  const roleAsli = (authUser?.role as Role) || 'Manpower / Staff';
  const bolehGantiRole = roleAsli === 'Super Admin';
  const [role, setRole] = useState<Role>(roleAsli);
  const [showProfil, setShowProfil] = useState(false);

  // Kalau data akun baru selesai dimuat / user ganti akun, samakan role aktif.
  React.useEffect(() => { setRole(roleAsli); }, [roleAsli]);
  const [activeWorkspace, setActiveWorkspace] = useState<'overview' | 'operations' | 'finance' | 'governance' | 'export'>('overview');
  
  // Tab states inside workspaces
  const [operationsTab, setOperationsTab] = useState<'database-karyawan' | 'attendance' | 'projects' |'paklaring' | 'fit-to-work' | 'sertifikasi' | 'sanksi'>('database-karyawan');
  const [financeTab, setFinanceTab] = useState<'base' | 'salary' | 'projection' | 'compliance' | 'invoice' | 'quotation'>('base');
  const [salarySubTab, setSalarySubTab] = useState<'bulanan' | 'harian' | 'mandays-payroll' | 'basis-data'>('bulanan');
  const [governanceTab, setGovernanceTab] = useState<'chart' | 'rbac' | 'users'>('chart');

  // ==========================================================================
  // SINKRONISASI URL <-> STATE (React Router) - biar tiap modul punya URL
  // sendiri (/dashboard, /manpower, /attendance, /project, /finance, /payroll,
  // /fit-to-work, /reports, /settings), refresh tetap di modul yang sama,
  // tombol Back/Forward browser jalan normal. Pendekatannya SENGAJA additive -
  // state (activeWorkspace/operationsTab/financeTab) dan seluruh logic/handler
  // yang udah ada TETAP dipertahankan persis sama, cuma disinkronkan dua arah
  // sama URL lewat 2 useEffect di bawah, tanpa restrukturisasi render tree.
  // ==========================================================================
  const location = useLocation();
  const navigate = useNavigate();

  type AppRoute = '/dashboard' | '/manpower' | '/attendance' | '/project' | '/fit-to-work' | '/finance' | '/payroll' | '/reports' | '/settings';

  const getRouteFromState = (): AppRoute => {
    if (activeWorkspace === 'overview') return '/dashboard';
    if (activeWorkspace === 'operations') {
      if (operationsTab === 'attendance') return '/attendance';
      if (operationsTab === 'projects') return '/project';
      if (operationsTab === 'fit-to-work') return '/fit-to-work';
      return '/manpower'; // database-karyawan & paklaring dianggap bagian Manpower
    }
    if (activeWorkspace === 'finance') {
      if (financeTab === 'salary') return '/payroll';
      return '/finance';
    }
    if (activeWorkspace === 'export') return '/reports';
    return '/settings'; // governance
  };

  const applyRouteToState = (pathname: string): boolean => {
    switch (pathname) {
      case '/dashboard':
        setActiveWorkspace('overview');
        return true;
      case '/manpower':
        setActiveWorkspace('operations');
        setOperationsTab((prev) => (prev === 'attendance' || prev === 'projects' || prev === 'fit-to-work' ? 'database-karyawan' : prev));
        return true;
      case '/attendance':
        setActiveWorkspace('operations');
        setOperationsTab('attendance');
        return true;
      case '/project':
        setActiveWorkspace('operations');
        setOperationsTab('projects');
        return true;
      case '/fit-to-work':
        setActiveWorkspace('operations');
        setOperationsTab('fit-to-work');
        return true;
      case '/finance':
        setActiveWorkspace('finance');
        setFinanceTab((prev) => (prev === 'salary' ? 'base' : prev));
        return true;
      case '/payroll':
        setActiveWorkspace('finance');
        setFinanceTab('salary');
        return true;
      case '/reports':
        setActiveWorkspace('export');
        return true;
      case '/settings':
        setActiveWorkspace('governance');
        return true;
      default:
        return false;
    }
  };

  // Penjaga anti-pingpong: pas URL yang ngubah state, efek "state -> URL"
  // HARUS dilewati sekali - kalau nggak, dua efek ini bakal saling dorong terus
  // (URL ubah state -> state ubah URL -> URL ubah state -> ...) yang bikin app
  // keliatan nge-refresh/glitch sendiri terus-terusan dan render jadi berat.
  const syncingFromUrlRef = React.useRef(false);

  // URL -> state: jalan pas app pertama dibuka/di-refresh, DAN pas tombol
  // Back/Forward browser dipencet (location.pathname berubah dari luar).
  useEffect(() => {
    if (location.pathname === '/') {
      navigate('/dashboard', { replace: true });
      return;
    }
    syncingFromUrlRef.current = true;
    const applied = applyRouteToState(location.pathname);
    if (!applied) {
      // URL nggak dikenal -> balikin ke dashboard, jangan biarin blank page
      navigate('/dashboard', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // state -> URL: jalan tiap kali pengguna pindah workspace/tab lewat sidebar
  // atau navigasi internal manapun - URL langsung ke-update biar bisa
  // di-bookmark/di-refresh/dipakai tombol Back nanti.
  useEffect(() => {
    // Perubahan state ini datangnya DARI URL (Back/Forward/refresh), jadi
    // nggak perlu navigate lagi - cukup reset penjaganya.
    if (syncingFromUrlRef.current) {
      syncingFromUrlRef.current = false;
      return;
    }
    const expectedRoute = getRouteFromState();
    if (expectedRoute !== location.pathname) {
      navigate(expectedRoute);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace, operationsTab, financeTab]);


  const [rbacSettings, setRbacSettings] = useState<Record<Role, Record<string, boolean>>>(DEFAULT_MODULE_ACCESS);
  const [projectActiveTab, setProjectActiveTab] = useState<'rekrutmen' | 'kpi' | 'mandays' | 'gaji' | 'sp' | 'invoice'>('rekrutmen');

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

  // triggerToast dipertahankan (nama & tanda tangan sama) biar puluhan
  // pemanggilan yang udah ada di file ini nggak perlu diubah - sekarang cuma
  // nerusin ke sistem toast GLOBAL (bisa dipanggil dari komponen manapun).
  const { showToast } = useToast();
  const askConfirm = useConfirm();
  const triggerToast = (text: string, type: 'info' | 'success' | 'warning' = 'success') => {
    showToast(text, type);
  };

  const hasAccess = (moduleId: string) => {
    return rbacSettings[role]?.[moduleId] ?? false;
  };

  // Ambil matriks RBAC tersimpan dari server pas app dibuka. Ini yang bikin
  // perubahan Super Admin kerasa di SEMUA user, bukan cuma di browser dia.
  React.useEffect(() => {
    api.get('/api/rbac')
      .then((data: { role: string; access: Record<string, boolean> }[]) => {
        if (!data.length) return;
        setRbacSettings((prev) => {
          const next = JSON.parse(JSON.stringify(prev));
          data.forEach((row) => {
            if (next[row.role as Role]) next[row.role as Role] = row.access;
          });
          return next;
        });
      })
      .catch(() => console.warn('Gagal ambil matriks RBAC dari server, pakai bawaan.'));
  }, []);

  // Dengerin perubahan RBAC dari admin lain secara realtime - begitu Super
  // Admin ngubah hak akses, menu di layar user lain langsung nyesuaiin tanpa
  // perlu refresh.
  const { socket, connected: socketConnected } = useSocket();
  React.useEffect(() => {
    if (!socket) return;
    const onRbacUpdated = (row: { role: string; access: Record<string, boolean> }) => {
      setRbacSettings((prev) => {
        if (!prev[row.role as Role]) return prev;
        return { ...prev, [row.role as Role]: row.access };
      });
    };
    const onRbacReset = () => setRbacSettings(JSON.parse(JSON.stringify(DEFAULT_MODULE_ACCESS)));
    socket.on('rbac:updated', onRbacUpdated);
    socket.on('rbac:deleted', onRbacReset);
    return () => {
      socket.off('rbac:updated', onRbacUpdated);
      socket.off('rbac:deleted', onRbacReset);
    };
  }, [socket]);

  const handleToggleAccess = (r: Role, moduleId: string) => {
    const accessBaru = { ...rbacSettings[r], [moduleId]: !rbacSettings[r]?.[moduleId] };
    setRbacSettings(prev => ({ ...prev, [r]: accessBaru }));

    // Simpan ke server supaya berlaku buat semua orang, bukan cuma di sini.
    api.post('/api/rbac', { role: r, access: accessBaru }).catch((err) => {
      console.error('Gagal simpan matriks RBAC ke server:', err);
      triggerToast('Perubahan hak akses gagal disimpan ke server', 'warning');
    });

    triggerToast(`Akses modul diperbarui untuk ${getRoleLabel(r)}`, 'info');
  };

  const handleReset = () => {
    setRbacSettings(JSON.parse(JSON.stringify(DEFAULT_MODULE_ACCESS)));
    api.delete('/api/rbac').catch((err) => {
      console.error('Gagal reset matriks RBAC di server:', err);
    });
    triggerToast('Konfigurasi matriks RBAC dikembalikan ke awal', 'success');
  };

  // Label yang DITAMPILKAN ke user - beda dari nilai Role asli (yang tetap
  // 'Super Admin' di internal/RBAC logic) supaya nggak perlu ubah puluhan
  // pengecekan role === 'Super Admin' yang tersebar di banyak file.
  const getRoleLabel = (r: Role): string => r;

  // Helper names and profiles for simulated roles
  const getSimulatedUser = (currentRole: Role) => {
    switch (currentRole) {
      case 'Super Admin':
        return { name: 'Hendra', avatar: 'HE', title: 'System Administrator & DevOps' };
      case 'Admin':
        return { name: 'Ir. Hermawan Sutisna', avatar: 'HS', title: 'Administrator Operasional' };
      case 'HR & Payroll Mgr':
        return { name: 'Diana Putiri, M.Psi', avatar: 'DP', title: 'Head of Human Resources' };
      case 'Project Manager':
        return { name: 'Cahyo Utomo', avatar: 'CU', title: 'Site Operations Manager' };
      case 'Manpower / Staff':
        return { name: 'Ahmad Subarjo', avatar: 'AS', title: 'Teknisi Lapangan (Site Alpha)' };
    }
  };

  // Identitas yang ditampilkan = akun yang BENERAN login (bukan hasil simulasi
  // role). Dropdown "Lihat sebagai" cuma buat nyoba tampilan hak akses lain,
  // nggak ganti siapa yang lagi masuk.
  // Hak UBAH data: hanya Super Admin & Admin. Peran lain sepenuhnya baca-saja.
  // CATATAN: ini murni untuk tampilan (menyembunyikan tombol). Keamanan
  // sesungguhnya ada di backend - route menolak 403 walau tombolnya dipaksa.
  const bolehUbahData = role === 'Super Admin' || role === 'Admin';
  // Hak kelola RBAC & persetujuan akun: KHUSUS Super Admin.
  const bolehKelolaSistem = role === 'Super Admin';

  const simulasi = getSimulatedUser(role);
  const inisial = (nama: string) =>
    nama.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'U';

  const activeUser = authUser
    ? {
        name: authUser.name || authUser.email,
        avatar: inisial(authUser.name || authUser.email),
        title: simulasi.title,
      }
    : simulasi;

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
        Sistem Keamanan Kepegawaian (RBAC) mendeteksi bahwa akun Anda saat ini (<span className="font-semibold text-slate-800">{getRoleLabel(role)}</span>) tidak memiliki otorisasi penuh untuk melihat data rahasia ini.
      </p>
      
      <div className="bg-slate-50 rounded-xl p-4 mt-6 text-left border border-slate-100">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Mengapa saya melihat ini?</h4>
        <p className="text-xs text-slate-500 leading-relaxed">
          {requiredRoleDescription}
        </p>
      </div>

      {bolehGantiRole && (
        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row justify-center items-center gap-3">
          <p className="text-xs text-slate-400 font-medium">Uji simulasi dengan mengganti peran di kanan atas:</p>
          <select 
            value={role}
            onChange={(e) => {
              setRole(e.target.value as Role);
              triggerToast(`Beralih ke peran: ${getRoleLabel(e.target.value as Role)}`, 'success');
            }}
            className="bg-blue-600 border-0 text-white text-xs font-bold rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-300 focus:outline-none cursor-pointer hover:bg-blue-700 transition-all shadow-sm"
          >
            {ROLES.map(r => (
              <option key={r} value={r} className="text-slate-800 bg-white">{getRoleLabel(r)}</option>
            ))}
          </select>
        </div>
      )}
    </motion.div>
  );

  return (
    <AppProvider>
      <div
        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
        className="overflow-hidden bg-slate-50/60 font-sans antialiased text-slate-800"
      >
        
        {/* Brand New Modern Navigation Sidebar */}
        <aside className="absolute left-0 top-0 bottom-0 w-70 bg-slate-950 text-slate-400 flex-col border-r border-slate-800/20 shadow-2xl hidden md:flex z-20">
          
          {/* Logo Brand Header */}
          <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800/30">
            <img
              src="/logo.png"
              alt="Ikagi Logo"
              className="w-12 h-12 object-contain shrink-0 bg-white rounded-lg p-1"
            />
          
            <div>
              <h1 className="text-white font-black text-sm tracking-tight leading-none flex items-center">
                INSAN KARYA ENERGI
              </h1>
              <p className="text-[10px] text-slate-500 font-medium tracking-wide mt-2 uppercase">Ikagi Workspace</p>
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

            {/* Quick Helper Reference - cuma relevan buat Super Admin yang
                bisa ganti-ganti peran */}
            {bolehGantiRole && (
            <div className="bg-slate-900/45 rounded-2xl p-4 border border-slate-900 text-left">
              <div className="flex items-center space-x-2 text-slate-300 text-xs font-bold mb-1.5">
              </div>
            </div>
            )}
          </div>

          {/* User Account Context Card */}
          <div className="p-4 border-t border-slate-900 bg-slate-950/90 flex flex-col gap-2">
            <button
              onClick={() => setShowProfil(true)}
              className="w-full bg-slate-900/60 hover:bg-slate-900 rounded-xl p-3 border border-slate-800/40 hover:border-slate-700 flex items-center space-x-3 transition-colors text-left group"
              title="Buka pengaturan akun"
            >
              <div className="w-9 h-9 rounded-xl bg-linear-to-tr from-slate-800 to-slate-700 border border-slate-600/30 flex items-center justify-center text-xs font-bold text-slate-200 font-mono shadow-sm shrink-0">
                {activeUser.avatar}
              </div>
              <div className="overflow-hidden flex-1">
                <p className="text-xs text-white font-bold truncate leading-snug">{activeUser.name}</p>
                <p className="text-[10px] text-slate-500 font-medium truncate leading-none mt-1">{getRoleLabel(role)}</p>
              </div>
              <Settings className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300 shrink-0 transition-colors" />
            </button>
            
            {/* Penanda status realtime - hijau berkedip = tersambung ke server
                dan siap nerima perubahan dari pengguna lain. Abu-abu = putus,
                artinya perubahan orang lain baru kelihatan setelah refresh. */}
            <div className="flex items-center justify-between px-1 text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
              <span className="flex items-center" title={socketConnected ? 'Realtime aktif - perubahan pengguna lain langsung masuk' : 'Realtime terputus - perlu refresh untuk melihat perubahan terbaru'}>
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full mr-1.5",
                  socketConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-600"
                )}></span>
                {socketConnected ? 'Realtime Aktif' : 'Realtime Putus'}
              </span>
            </div>

            <button
              onClick={async () => {
                if (!(await askConfirm('Apakah kamu yakin mau keluar dari sistem?', { title: 'Keluar', confirmText: 'Ya, Keluar' }))) return;
                window.localStorage.removeItem('token');
                window.localStorage.removeItem('authUser');
                window.sessionStorage.removeItem('token');
                window.sessionStorage.removeItem('authUser');
                window.location.reload();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 mt-1 bg-slate-900/60 hover:bg-rose-950/60 border border-slate-800/40 hover:border-rose-900/50 text-slate-400 hover:text-rose-300 text-[11px] font-bold rounded-xl transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </aside>

        {/* Main Work Content Area */}
        <div className="absolute top-0 bottom-0 right-0 left-0 md:left-70 flex flex-col min-h-0 overflow-hidden">
          
          {/* Universal Header */}
          <header className="h-16 bg-white border-b border-slate-200/80 flex items-center justify-between px-4 sm:px-6 gap-3 shrink-0 z-10 shadow-sm shadow-slate-100/50">
            <div className="flex items-center space-x-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider hidden lg:inline">
                  IKAGI WORKSPACE
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden lg:inline" />
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider truncate">
                  {WORKSPACES.find(w => w.id === activeWorkspace)?.name}
                </span>
              </div>
            </div>

            {/* Simulated Live Time & Active Switchers */}
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              
              {/* Pengalih peran - HANYA buat Super Admin (buat nguji tampilan role
                  lain). Role lain cuma lihat label peran mereka sendiri. */}
              {bolehGantiRole ? (
                <div className="flex items-center gap-2 bg-slate-100/80 hover:bg-slate-100 p-1.5 rounded-xl border border-slate-200/60 transition-all">
                  <User className="w-3.5 h-3.5 text-slate-500 ml-1.5" />
                  <span className="text-xs font-semibold text-slate-500 hidden md:inline">LIHAT SEBAGAI:</span>
                  <select 
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value as Role);
                      triggerToast(`Beralih simulasi ke: ${getRoleLabel(e.target.value as Role)}`, 'success');
                    }}
                    className="bg-white border border-slate-200 text-slate-800 text-xs font-bold rounded-lg p-1 px-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer shadow-xs"
                  >
                    {ROLES.map(r => (
                      <option key={r} value={r}>{getRoleLabel(r)}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-slate-100/80 p-1.5 px-3 rounded-xl border border-slate-200/60">
                  <User className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-500 hidden md:inline">PERAN:</span>
                  <span className="text-xs font-bold text-slate-800">{getRoleLabel(role)}</span>
                </div>
              )}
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
          <main ref={mainScrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 md:p-8 space-y-6 md:space-y-8 bg-slate-50/50">
            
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
                    <div className="bg-linear-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-6 md:p-8 shadow-xl relative overflow-hidden border border-slate-800">
                      <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl -mr-20 -mt-20"></div>
                      <div className="absolute bottom-0 right-1/3 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl"></div>
                      
                      <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-[10px] bg-blue-500/25 text-blue-300 font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border border-blue-500/20">
                              Otoritas: {getRoleLabel(role)}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                          </div>
                          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight">
                            Selamat Datang Kembali, {activeUser.name}!
                          </h2>
                          <p className="text-xs text-slate-300 mt-1.5 max-w-xl font-normal leading-relaxed">
                            {activeUser.title} Sistem manajemen terpadu PT. Insan Karya Energi.
                          </p>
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
                        <div className="grid grid-cols-1 gap-6">
                          
                          {/* Financial Budgets (Restricted) */}
                          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-6">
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

                        </div>

                        {/* Attendance snapshot widget */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                            <div>
                              <h3 className="text-sm font-bold text-slate-800">Status Mandays</h3>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">DIREKAP SECARA KONSOLIDASI DARI ABSENSI HARIAN</p>
                            </div>
                            <button
                              onClick={() => { bumpNav(); setActiveWorkspace('operations'); setOperationsTab('attendance'); }}
                              className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                            >
                              Lihat Log Detail
                            </button>
                          </div>
                          <MandaysStatusWidget role={role} />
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
                           Project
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
                          Database Karyawan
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
                          Log Kegiatan & Absensi Harian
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
                          Paklaring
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
                           Fit to Work
                        </button>
                      )}

                      {hasAccess('m1') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('sertifikasi'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'sertifikasi' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                           Sertifikasi
                        </button>
                      )}

                      {/* Sanksi ikut hak akses Surat Peringatan (m12) - sama-sama modul disiplin. */}
                      {hasAccess('m12') && (
                        <button
                          onClick={() => { bumpNav(); setOperationsTab('sanksi'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            operationsTab === 'sanksi' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                           Sanksi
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

                    {operationsTab === 'sertifikasi' && (
                      <div>
                        {hasAccess('m1') ? (
                          <CertificationWidget role={role} />
                        ) : (
                          renderRbacShield('Sertifikasi', 'Anda tidak memiliki hak akses untuk modul Sertifikasi.')
                        )}
                      </div>
                    )}

                    {operationsTab === 'sanksi' && (
                      <div>
                        {hasAccess('m12') ? (
                          <SanctionWidget role={role} />
                        ) : (
                          renderRbacShield('Sanksi', 'Anda tidak memiliki hak akses untuk modul Sanksi.')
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
                          Finance Project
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
                          Gaji & Payroll Budgets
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
                          Proyeksi & Management Fee 5%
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
                          Kepatuhan & Asuransi (BPJS)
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
                          Pelacakan Invoice Klien
                        </button>
                      )}

                      {hasAccess('m7') && (
                        <button
                          onClick={() => { bumpNav(); setFinanceTab('quotation'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            financeTab === 'quotation' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                           Quotation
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
                                Rekap Mandays & Payroll
                              </button>
                              <button
                                onClick={() => { bumpNav(); setSalarySubTab('basis-data'); }}
                                className={cn(
                                  "px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap",
                                  salarySubTab === 'basis-data' ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                )}
                              >
                                Basis Data Payroll
                              </button>
                            </div>

                            {salarySubTab === 'bulanan' ? (
                              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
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

                    {financeTab === 'quotation' && (
                      <div>
                        {hasAccess('m7') ? (
                          <QuotationWidget role={role} />
                        ) : (
                          renderRbacShield('Quotation', 'Pembuatan surat penawaran harga (quotation) hanya dapat diakses oleh level HR/Finance Mgr dan C-Level.')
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
                           Struktur Bagan & Jabatan
                        </button>
                      )}

                      {bolehKelolaSistem && hasAccess('m10') && (
                        <button
                          onClick={() => { bumpNav(); setGovernanceTab('rbac'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            governanceTab === 'rbac' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                           Konfigurator Matriks RBAC
                        </button>
                      )}

                      {bolehKelolaSistem && hasAccess('m10') && (
                        <button
                          onClick={() => { bumpNav(); setGovernanceTab('users'); }}
                          className={cn(
                            "pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap",
                            governanceTab === 'users' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600"
                          )}
                        >
                           Manajemen Pengguna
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
                        {bolehKelolaSistem && hasAccess('m10') ? (
                          <RbacWidget 
                            currentRole={role}
                            menuItems={RBAC_MENU_ITEMS}
                            rbacSettings={rbacSettings}
                            onToggleAccess={handleToggleAccess}
                            onReset={handleReset}
                          />
                        ) : (
                          renderRbacShield('Konfigurator Matriks RBAC', 'Konfigurator Matriks Otoritas Keamanan (RBAC) dilindungi secara ketat. HANYA Super Admin yang dapat mengubah matriks hak akses. Admin sekalipun tidak memiliki wewenang di sini.')
                        )}
                      </div>
                    )}

                    {governanceTab === 'users' && (
                      <div>
                        {bolehKelolaSistem && hasAccess('m10') ? (
                          <UserManagementWidget role={role} />
                        ) : (
                          renderRbacShield('Manajemen Pengguna', 'Persetujuan akun baru, verifikasi email, dan pengaturan role pengguna HANYA dapat dilakukan oleh Super Admin.')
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

      {/* Pengaturan Akun - dibuka dari kartu user di sidebar */}
      {showProfil && authUser && (
        <ProfileSettingsModal
          user={authUser}
          onClose={() => setShowProfil(false)}
          onUpdated={setAuthUser}
        />
      )}

      {/* Modal Detail Karyawan - global, bisa dipicu dari widget manapun lewat
          setEmployeeDetailTarget(nama/id) di context */}
      <EmployeeDetailModal role={role} />
    </AppProvider>
  );
}

// Toast & Socket dibungkus DI LUAR AppInner (dan di luar AppProvider) supaya
// store.tsx (AppProvider) bisa pakai useSocket()/useToast() juga buat
// sinkronisasi realtime + notifikasi, bukan cuma AppInner doang.
// Gerbang autentikasi - dipasang di LUAR AppInner supaya seluruh dashboard
// (termasuk semua provider & fetch data) baru dibikin SETELAH user beneran
// login. Token dicek ke backend dulu (bukan cuma "ada tokennya" doang), biar
// token kedaluwarsa/akun dinonaktifkan otomatis dilempar balik ke login.
function AuthGate() {
  const [status, setStatus] = React.useState<'checking' | 'in' | 'out'>('checking');
  // Data akun yang lagi login - dipakai buat nampilin nama & avatar di
  // sidebar/banner, dan jadi sumber data di modal Pengaturan Akun.
  const [authUser, setAuthUser] = React.useState<AuthUser | null>(null);

  const readToken = () => window.localStorage.getItem('token') || window.sessionStorage.getItem('token');

  React.useEffect(() => {
    const token = readToken();
    if (!token) {
      setStatus('out');
      return;
    }
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.user) setAuthUser(data.user);
          setStatus('in');
        } else {
          // Token nggak valid lagi - bersihin biar nggak nyangkut
          window.localStorage.removeItem('token');
          window.localStorage.removeItem('authUser');
          window.sessionStorage.removeItem('token');
          window.sessionStorage.removeItem('authUser');
          setStatus('out');
        }
      })
      .catch(() => setStatus('out'));
  }, []);

  if (status === 'checking') {
    return (
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }} className="flex items-center justify-center bg-slate-50 text-xs font-semibold text-slate-400">
        Memeriksa sesi...
      </div>
    );
  }

  if (status === 'out') {
    return <Login onLogin={(u) => { setAuthUser(u); setStatus('in'); }} />;
  }

  return (
    <BrowserRouter>
      <ToastProvider>
        <ConfirmProvider>
          <SocketProvider>
            <AppInner authUser={authUser} setAuthUser={setAuthUser} />
          </SocketProvider>
        </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default function App() {
  return <AuthGate />;
}