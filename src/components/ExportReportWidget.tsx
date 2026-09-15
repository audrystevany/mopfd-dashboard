import React, { useState, useMemo } from 'react';
import { 
  Download, FileSpreadsheet, Search, Filter, CheckSquare, 
  Square, RefreshCw, Printer, AlertCircle, FileText, CheckCircle2,
  ListFilter, Eye, Info, Calendar
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { Role } from '../types';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { 
  mockInsurance, mockInvoices, mockRecruitment, mockSalary 
} from '../data';

interface ColumnConfig {
  key: string;
  label: string;
  visible: boolean;
}

export function ExportReportWidget({ 
  role, 
  detailed = false, 
  onNavigate 
}: { 
  role: Role; 
  detailed?: boolean; 
  onNavigate?: () => void;
}) {
  const { 
    manpowerList, 
    attendanceHistory, 
    kpiList, 
    warningLetters, 
    invoiceList, 
    insuranceList,
    projectHistory,
  } = useAppContext();

  // Active module for export selection
  const [selectedModule, setSelectedModule] = useState<string>('m11');
  
  // Search and general filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  
  // Custom sorting state
  const [sortField, setSortField] = useState<string>('');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Format choice (CSV or JSON)
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');

  // Notification Toast State
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  // Define modules lists that can be exported
  const MODULES = [
    { id: 'm11', name: 'Modul Manpower (Base Data)', category: 'Operations' },
    { id: 'm1', name: 'Kegiatan & Absensi (Attendance Log)', category: 'Operations' },
    { id: 'm2', name: 'KPI Manpower (Performance)', category: 'Operations' },
    { id: 'm9', name: 'Rekap Mandays per Project', category: 'Operations' },
    { id: 'm12', name: 'Surat Peringatan (Discipline Records)', category: 'Operations' },
    { id: 'm3', name: 'Salary Manpower (Payroll budgets)', category: 'Finance' },
    { id: 'm6', name: 'Kepatuhan & Asuransi (Insurance)', category: 'Finance' },
    { id: 'm7', name: 'Pelacakan Invoice (Invoices)', category: 'Finance' },
    { id: 'm8', name: 'Pelacakan Rekrutmen (Recruitment)', category: 'Finance' }
  ];

  // Derive all project list. Digabung dari Manpower.project (proyek utama)
  // DAN projectHistory (penempatan aktif) - supaya proyek KEDUA/dst milik
  // karyawan yang aktif di banyak proyek sekaligus tetap muncul di filter,
  // bukan cuma proyek utamanya.
  //
  // CATATAN/BATASAN: baris laporan Manpower (modul m11 dkk) masih satu baris
  // per karyawan dengan satu kolom "Lokasi Proyek" (dari Manpower.project) -
  // kalau karyawan itu concurrent di >1 proyek, baris laporan itu tetap cuma
  // nampilin proyek utamanya. Memecah jadi satu baris per (karyawan, proyek)
  // butuh perubahan struktur laporan yang lebih besar, belum dilakukan di sini.
  const allProjects = useMemo(() => {
    const fromManpower = manpowerList.map(m => m.project);
    const fromPlacements = projectHistory.map(p => p.project);
    return Array.from(new Set([...fromManpower, ...fromPlacements]));
  }, [manpowerList, projectHistory]);

  // Define full columns schema per module
  const COLUMNS_SCHEMA: Record<string, ColumnConfig[]> = {
    m11: [
      { key: 'id', label: 'ID Karyawan', visible: true },
      { key: 'name', label: 'Nama Karyawan', visible: true },
      { key: 'role', label: 'Posisi/Jabatan', visible: true },
      { key: 'project', label: 'Lokasi Proyek', visible: true },
      { key: 'status', label: 'Status Absen', visible: true },
      { key: 'basicSalary', label: 'Gaji Pokok (IDR)', visible: true },
      { key: 'allowance', label: 'Tunjangan (IDR)', visible: true },
      { key: 'overtimeHours', label: 'Jam Lembur', visible: true },
      { key: 'overtimeRate', label: 'Tarif Lembur/Jam', visible: true },
    ],
    m1: [
      { key: 'date', label: 'Tanggal Absen', visible: true },
      { key: 'manpowerId', label: 'ID Karyawan', visible: true },
      { key: 'name', label: 'Nama Lengkap', visible: true },
      { key: 'role', label: 'Jabatan', visible: true },
      { key: 'project', label: 'Lokasi Proyek', visible: true },
      { key: 'status', label: 'Status Kehadiran', visible: true },
      { key: 'overtimeHours', label: 'Lembur Harian (Jam)', visible: true },
    ],
    m2: [
      { key: 'id', label: 'ID Karyawan', visible: true },
      { key: 'name', label: 'Nama Karyawan', visible: true },
      { key: 'score', label: 'Skor Kinerja (KPI)', visible: true },
      { key: 'trend', label: 'Arah Tren', visible: true },
    ],
    m9: [
      { key: 'projectName', label: 'Proyek / Site', visible: true },
      { key: 'headcount', label: 'Jumlah Headcount', visible: true },
      { key: 'totalMandays', label: 'Total Mandays Terisi', visible: true },
      { key: 'avgMandays', label: 'Rata-rata Mandays/Staff', visible: true },
    ],
    m12: [
      { key: 'id', label: 'ID Surat SP', visible: true },
      { key: 'manpowerId', label: 'ID Karyawan', visible: true },
      { key: 'manpowerName', label: 'Nama Karyawan', visible: true },
      { key: 'role', label: 'Jabatan', visible: true },
      { key: 'project', label: 'Lokasi Proyek', visible: true },
      { key: 'type', label: 'Tingkat SP', visible: true },
      { key: 'dateIssued', label: 'Tanggal Terbit', visible: true },
      { key: 'reason', label: 'Alasan Pelanggaran', visible: true },
      { key: 'status', label: 'Status Keaktifan', visible: true },
      { key: 'notes', label: 'Catatan Perbaikan', visible: true },
      { key: 'authorizedBy', label: 'Pejabat Penandatangan', visible: true },
    ],
    m3: [
      { key: 'month', label: 'Bulan Anggaran', visible: true },
      { key: 'budget', label: 'Budget Plafon (M IDR)', visible: true },
      { key: 'actual', label: 'Aktual Biaya Gaji (M IDR)', visible: true },
      { key: 'variance', label: 'Selisih Anggaran (M IDR)', visible: true },
    ],
    m6: [
      { key: 'manpowerId', label: 'ID Karyawan', visible: true },
      { key: 'manpowerName', label: 'Nama Karyawan', visible: true },
      { key: 'bpjsKetenagakerjaan', label: 'BPJS Ketenagakerjaan', visible: true },
      { key: 'bpjsKesehatan', label: 'BPJS Kesehatan', visible: true },
      { key: 'lastChecked', label: 'Terakhir Audit', visible: true },
    ],
    m7: [
      { key: 'id', label: 'Nomor Invoice', visible: true },
      { key: 'client', label: 'Nama Klien', visible: true },
      { key: 'amount', label: 'Jumlah Tagihan (IDR)', visible: true },
      { key: 'status', label: 'Status Invoice', visible: true },
    ],
    m8: [
      { key: 'role', label: 'Posisi yang Dibuka', visible: true },
      { key: 'target', label: 'Target Kebutuhan', visible: true },
      { key: 'fulfilled', label: 'Telah Terpenuhi', visible: true },
      { key: 'shortage', label: 'Kurang Kebutuhan', visible: true },
    ]
  };

  // State to hold custom column visibility settings for the selected module
  const [customColumns, setCustomColumns] = useState<Record<string, ColumnConfig[]>>(COLUMNS_SCHEMA);

  const activeColumns = useMemo(() => {
    return (customColumns[selectedModule] || COLUMNS_SCHEMA[selectedModule] || []).filter(c => c.visible);
  }, [selectedModule, customColumns]);

  // Reset columns visibility to default
  const handleResetColumns = () => {
    setCustomColumns(prev => ({
      ...prev,
      [selectedModule]: COLUMNS_SCHEMA[selectedModule].map(col => ({ ...col, visible: true }))
    }));
    triggerNotification('Konfigurasi kolom telah dikembalikan ke standar.');
  };

  // Toggle single column visibility
  const handleToggleColumn = (colKey: string) => {
    setCustomColumns(prev => {
      const currentList = prev[selectedModule] || COLUMNS_SCHEMA[selectedModule];
      const updated = currentList.map(c => {
        if (c.key === colKey) {
          // Keep at least one column visible
          const activeCount = currentList.filter(item => item.visible).length;
          if (c.visible && activeCount <= 1) {
            triggerNotification('Minimal harus ada 1 kolom yang dipilih!', 'error');
            return c;
          }
          return { ...c, visible: !c.visible };
        }
        return c;
      });
      return {
        ...prev,
        [selectedModule]: updated
      };
    });
  };

  // Extract, Filter, and Format the raw data list depending on active selection
  const rawData = useMemo(() => {
    switch (selectedModule) {
      case 'm11':
        return manpowerList;
      
      case 'm1': {
        // Flatten attendance log
        const list: any[] = [];
        attendanceHistory.forEach(day => {
          day.records.forEach(r => {
            list.push({
              date: day.date,
              manpowerId: r.id,
              name: r.name,
              role: r.role,
              project: r.project,
              status: r.status,
              overtimeHours: r.overtimeHours
            });
          });
        });
        // fallback if history empty
        if (list.length === 0) {
          manpowerList.forEach(m => {
            list.push({
              date: new Date().toISOString().split('T')[0],
              manpowerId: m.id,
              name: m.name,
              role: m.role,
              project: m.project,
              status: m.status,
              overtimeHours: m.overtimeHours
            });
          });
        }
        return list;
      }
      
      case 'm2':
        return kpiList;
      
      case 'm9': {
        // Mandays per Project Recap
        const projectNames = Array.from(new Set(manpowerList.map(m => m.project)));
        return projectNames.map(proj => {
          const headcount = manpowerList.filter(m => m.project === proj).length;
          // count mandays
          let totalMandays = 0;
          attendanceHistory.forEach(day => {
            day.records.forEach(r => {
              if (r.project === proj && (r.status === 'Hadir' || r.status === 'Dinas Luar')) {
                totalMandays++;
              }
            });
          });
          const avgMandays = headcount > 0 ? Number((totalMandays / headcount).toFixed(1)) : 0;
          return {
            projectName: proj,
            headcount,
            totalMandays,
            avgMandays
          };
        });
      }
      
      case 'm12':
        return warningLetters;
      
      case 'm3':
        return mockSalary.map(s => ({
          ...s,
          variance: Number((s.budget - s.actual).toFixed(2))
        }));
      
      case 'm6':
        return insuranceList;
      
      case 'm7':
        return invoiceList;
      
      case 'm8':
        return mockRecruitment.map(r => ({
          ...r,
          shortage: Math.max(0, r.target - r.fulfilled)
        }));

      default:
        return [];
    }
  }, [selectedModule, manpowerList, attendanceHistory, kpiList, warningLetters, insuranceList, invoiceList]);

  // Apply filters on the raw data
  const filteredData = useMemo(() => {
    let result = [...rawData];

    // Search Query filter
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      result = result.filter(row => {
        return Object.values(row).some(val => {
          if (val === null || val === undefined) return false;
          return String(val).toLowerCase().includes(q);
        });
      });
    }

    // Project / Site filter (where applicable)
    if (projectFilter !== 'Semua') {
      result = result.filter(row => {
        const pField = row.project || row.projectName;
        return pField && pField === projectFilter;
      });
    }

    // Status filter (where applicable)
    if (statusFilter !== 'Semua') {
      result = result.filter(row => {
        return row.status && row.status === statusFilter;
      });
    }

    // Apply Sorting
    if (sortField) {
      result.sort((a, b) => {
        const aVal = a[sortField];
        const bVal = b[sortField];

        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        }
        
        const strA = String(aVal || '').toLowerCase();
        const strB = String(bVal || '').toLowerCase();
        if (strA < strB) return sortDirection === 'asc' ? -1 : 1;
        if (strA > strB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [rawData, searchQuery, projectFilter, statusFilter, sortField, sortDirection]);

  // Available statuses in current module for filter selector
  const availableStatuses = useMemo(() => {
    const statuses = rawData.map(r => r.status).filter(Boolean);
    return Array.from(new Set(statuses));
  }, [rawData]);

  // Handle click on table header to sort
  const handleRequestSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Build client-side CSV output and trigger download
  const handleExportFile = () => {
    if (filteredData.length === 0) {
      triggerNotification('Tidak ada data yang dapat diekspor dengan filter saat ini!', 'error');
      return;
    }

    const modName = MODULES.find(m => m.id === selectedModule)?.name || 'Laporan';
    const cleanModName = modName.replace(/[^a-zA-Z0-9]/g, '_');
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `MOPF_Export_${cleanModName}_${timestamp}`;

    if (exportFormat === 'json') {
      // Export as formatted JSON
      const exportJson = filteredData.map(row => {
        const formattedRow: Record<string, any> = {};
        activeColumns.forEach(col => {
          formattedRow[col.label] = row[col.key];
        });
        return formattedRow;
      });

      const jsonStr = JSON.stringify(exportJson, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      triggerNotification(`Laporan JSON (${filteredData.length} baris) berhasil diekspor!`);
    } else {
      // Export as CSV
      const headers = activeColumns.map(col => `"${col.label.replace(/"/g, '""')}"`).join(',');
      
      const rows = filteredData.map(row => {
        return activeColumns.map(col => {
          let val = row[col.key];
          if (val === null || val === undefined) {
            val = '';
          }
          // Format large IDR numbers
          if (typeof val === 'number' && (col.key.includes('Salary') || col.key.includes('allowance') || col.key.includes('amount'))) {
            return `"${val}"`; // Keep numeric for Excel parsing
          }
          return `"${String(val).replace(/"/g, '""').replace(/\n/g, ' ')}"`;
        }).join(',');
      });

      const csvContent = [headers, ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      triggerNotification(`Laporan CSV (${filteredData.length} baris) berhasil diunduh!`);
    }
  };

  // If not detailed (rendering in Dashboard Widget overview grid)
  if (!detailed) {
    return (
      <Card className="col-span-1 md:col-span-2 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                Master Export Report
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Pusat Ekspor Laporan & Berkas</span>
            </div>
            {onNavigate && (
              <button 
                onClick={onNavigate}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
              >
                Ekspor Lanjutan &rarr;
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed mb-4">
            Unduh rekapitulasi data operasional, kehadiran, keuangan, dan rekam kepatuhan dalam format <strong>CSV (Excel-Ready)</strong> atau JSON dalam hitungan detik.
          </p>

          <div className="space-y-2.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Ekspor Cepat Berkas Utama</p>
            
            {/* Quick action button for Manpower */}
            <button
              type="button"
              onClick={() => {
                // Set to m11 & export
                setSelectedModule('m11');
                setTimeout(() => {
                  handleExportFile();
                }, 50);
              }}
              className="w-full flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-100 hover:bg-emerald-50/50 hover:border-emerald-200 transition-all text-left cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">Data Master Manpower (Base Data)</span>
              </div>
              <Download className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Quick action button for Attendance */}
            <button
              type="button"
              onClick={() => {
                setSelectedModule('m1');
                setTimeout(() => {
                  handleExportFile();
                }, 50);
              }}
              className="w-full flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-100 hover:bg-emerald-50/50 hover:border-emerald-200 transition-all text-left cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">Rekap Kehadiran (Attendance Logs)</span>
              </div>
              <Download className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className={cn(
          "fixed top-4 right-4 z-50 p-4 rounded-xl shadow-lg border text-sm font-bold flex items-center gap-2 animate-fade-in",
          notification.type === 'success' ? "bg-emerald-500 border-emerald-600 text-white" : "bg-rose-500 border-rose-600 text-white"
        )}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {notification.text}
        </div>
      )}

      {/* Main Export Card Dashboard */}
      <Card className="col-span-1 md:col-span-3">
        <div className="border-b border-slate-100 pb-4 mb-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2 text-lg">
                <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                Master Export Report
              </CardTitle>
              <span className="text-xs text-slate-400 font-mono uppercase mt-0.5 block">
                Ekspor Semua Data Modul ke Format Microsoft Excel (CSV) / JSON dengan Filter Kustom
              </span>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-center">
              <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-mono font-bold">
                PRO VERSION
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* LEFT PANEL: Module selection & formatting options */}
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                <ListFilter className="w-3.5 h-3.5 text-slate-500" />
                Pilih Modul Laporan
              </h4>
              <div className="space-y-1">
                {MODULES.map(m => {
                  const isActive = selectedModule === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        setSelectedModule(m.id);
                        setProjectFilter('Semua');
                        setStatusFilter('Semua');
                        setSearchQuery('');
                        setSortField('');
                      }}
                      className={cn(
                        "w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-between",
                        isActive 
                          ? "bg-slate-900 text-white shadow-sm" 
                          : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                      )}
                    >
                      <span className="truncate">{m.name}</span>
                      <span className={cn(
                        "text-[9px] px-1.5 py-0.5 rounded font-mono",
                        isActive ? "bg-slate-800 text-slate-300" : "bg-slate-200 text-slate-500"
                      )}>
                        {m.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column selection toggler */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60">
              <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-200">
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Konfig Kolom Ekspor
                </h4>
                <button 
                  onClick={handleResetColumns}
                  className="text-[9px] text-blue-600 hover:text-blue-800 font-bold"
                >
                  Reset Standar
                </button>
              </div>

              <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
                {(customColumns[selectedModule] || COLUMNS_SCHEMA[selectedModule] || []).map(col => {
                  const isVisible = col.visible;
                  return (
                    <button
                      key={col.key}
                      onClick={() => handleToggleColumn(col.key)}
                      className="w-full flex items-center gap-2 text-left text-xs text-slate-600 hover:text-slate-900 py-1"
                    >
                      {isVisible ? (
                        <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300 shrink-0" />
                      )}
                      <span className="truncate">{col.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Format & Trigger Download */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Format Berkas (File Format)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setExportFormat('csv')}
                    className={cn(
                      "py-1.5 rounded-lg border text-xs font-bold transition-all",
                      exportFormat === 'csv' 
                        ? "bg-white border-slate-900 text-slate-900 shadow-sm" 
                        : "bg-slate-100 border-transparent text-slate-500 hover:bg-slate-200"
                    )}
                  >
                    CSV (Excel)
                  </button>
                  <button
                    onClick={() => setExportFormat('json')}
                    className={cn(
                      "py-1.5 rounded-lg border text-xs font-bold transition-all",
                      exportFormat === 'json' 
                        ? "bg-white border-slate-900 text-slate-900 shadow-sm" 
                        : "bg-slate-100 border-transparent text-slate-500 hover:bg-slate-200"
                    )}
                  >
                    JSON
                  </button>
                </div>
              </div>

              <button
                onClick={handleExportFile}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/10"
              >
                <Download className="w-4 h-4" />
                Unduh Data Sekarang
              </button>
            </div>

          </div>

          {/* RIGHT PANEL: Live preview, stats, & advanced data filters */}
          <div className="lg:col-span-3 space-y-4">
            
            {/* Quick module metadata overview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Baris Terfilter</span>
                <span className="text-md font-bold text-slate-800">{filteredData.length}</span>
                <span className="text-[9px] text-slate-400 block mt-0.5">dari total {rawData.length} baris</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Format Keluaran</span>
                <span className="text-md font-bold text-blue-600 uppercase font-mono">{exportFormat}</span>
                <span className="text-[9px] text-slate-400 block mt-0.5">Excel-Ready</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Kolom Diekspor</span>
                <span className="text-md font-bold text-emerald-600">{activeColumns.length}</span>
                <span className="text-[9px] text-slate-400 block mt-0.5">dari {COLUMNS_SCHEMA[selectedModule]?.length} kolom</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Akses Otorisasi</span>
                <span className="text-md font-bold text-slate-700 truncate block">Authorized HR</span>
                <span className="text-[9px] text-emerald-500 font-mono block">● Full Access</span>
              </div>
            </div>

            {/* Advanced Live Filtering Bar */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari data instan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 text-xs rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
                />
              </div>

              {/* Filters shown dynamically based on module types */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Project selector */}
                {['m11', 'm1', 'm2', 'm12'].includes(selectedModule) && (
                  <div className="flex items-center space-x-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Site:</span>
                    <select
                      value={projectFilter}
                      onChange={(e) => setProjectFilter(e.target.value)}
                      className="bg-transparent border-0 text-xs font-bold text-slate-700 focus:ring-0 py-1 max-w-[130px] cursor-pointer"
                    >
                      <option value="Semua">Semua Site</option>
                      {allProjects.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Status selector */}
                {['m11', 'm1', 'm12', 'm7'].includes(selectedModule) && availableStatuses.length > 0 && (
                  <div className="flex items-center space-x-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200">
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Status:</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-transparent border-0 text-xs font-bold text-slate-700 focus:ring-0 py-1 cursor-pointer"
                    >
                      <option value="Semua">Semua Status</option>
                      {availableStatuses.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  onClick={() => {
                    setProjectFilter('Semua');
                    setStatusFilter('Semua');
                    setSearchQuery('');
                    setSortField('');
                    triggerNotification('Semua filter kustom dibersihkan.');
                  }}
                  title="Clear All Filters"
                  className="p-2 bg-white text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live Data Preview Box */}
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-slate-400" />
                  Pratinjau Data (Live Preview)
                </span>
                <span className="text-[10px] font-mono text-slate-400 italic">
                  Klik header kolom untuk mengurutkan (sort)
                </span>
              </div>

              <div className="overflow-x-auto max-h-[350px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50/75 sticky top-0 border-b border-slate-200 z-10 backdrop-blur-sm">
                    <tr>
                      {activeColumns.map(col => {
                        const isSorted = sortField === col.key;
                        return (
                          <th
                            key={col.key}
                            onClick={() => handleRequestSort(col.key)}
                            className={cn(
                              "px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors select-none",
                              isSorted && "bg-slate-100/80 text-slate-800"
                            )}
                          >
                            <div className="flex items-center gap-1">
                              {col.label}
                              {isSorted && (
                                <span className="text-[9px] text-blue-600">
                                  {sortDirection === 'asc' ? '▲' : '▼'}
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredData.length === 0 ? (
                      <tr>
                        <td colSpan={activeColumns.length || 1} className="py-12 text-center text-slate-400 font-medium">
                          Tidak ada data yang cocok dengan kriteria pencarian dan filter aktif Anda.
                        </td>
                      </tr>
                    ) : (
                      filteredData.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                          {activeColumns.map(col => {
                            let value = row[col.key];

                            // Dynamic high-fidelity formatter
                            if (col.key === 'basicSalary' || col.key === 'allowance' || col.key === 'amount') {
                              value = value !== undefined ? `Rp ${(value).toLocaleString()}` : '-';
                            }
                            if (col.key === 'budget' || col.key === 'actual' || col.key === 'variance') {
                              value = value !== undefined ? `Rp ${(value * 1000000).toLocaleString()}` : '-';
                            }

                            return (
                              <td 
                                key={col.key} 
                                className={cn(
                                  "px-4 py-3 font-medium text-slate-700",
                                  (col.key === 'id' || col.key === 'manpowerId') && "font-mono font-bold text-slate-600",
                                  col.key === 'name' && "font-bold text-slate-900"
                                )}
                              >
                                {String(value ?? '-')}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pro-Tips help box */}
            <div className="bg-slate-50 border border-slate-200/60 p-3 rounded-xl flex items-start gap-2.5 text-xs text-slate-500">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-700">Tips Format & Penggunaan Excel:</p>
                <p className="text-[11px] leading-relaxed mt-0.5">
                  Gunakan format <strong>CSV (Comma Separated Values)</strong> jika Anda berencana mengimpor data ke Microsoft Excel atau Google Sheets. Format CSV mendukung pembagian baris otomatis dan aman untuk volume ribuan data.
                </p>
              </div>
            </div>

          </div>

        </div>
      </Card>
    </div>
  );
}