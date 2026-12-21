import React, { useState } from 'react';
import { 
  Search, Plus, Filter, Trash2, CheckCircle2, XCircle, 
  AlertTriangle, FileText, Printer, ArrowLeft, Calendar, 
  User, MapPin, AlertCircle, Eye, ShieldAlert, Check
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { Role, WarningLetter } from '../types';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { useConfirm } from '../context/ConfirmContext';

// Teks dari data (mis. nama karyawan) WAJIB di-escape sebelum disisipkan ke
// HTML mentah (document.write) - jendela cetak satu origin dengan aplikasi,
// jadi nama berisi <script> bisa menjalankan kode di sesi user.
const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export function WarningLetterWidget({ 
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
  const { warningLetters, setWarningLetters, manpowerList, projectHistory, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();
  
  // Search and Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [projectFilter, setProjectFilter] = useState(filterProject || 'Semua');

  // Synchronize with external filterProject prop
  React.useEffect(() => {
    if (filterProject) {
      setProjectFilter(filterProject);
    }
  }, [filterProject]);

  // Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedManpowerId, setSelectedManpowerId] = useState('');

  // Karyawan baru dianggap "aktif" di suatu proyek kalau ada entri Riwayat
  // Penempatan yang masih aktif buat kombinasi orang+proyek itu. Kalau belum
  // ada histori penempatan sama sekali (data lama), tetap ditampilkan sebagai
  // fallback. Ini nyegah nama karyawan yang udah dipindah/dihapus dari
  // penugasan proyek itu masih nongol di dropdown pemilihan SP.
  const isActiveInProject = (manpowerId: string, project: string): boolean => {
    const entries = projectHistory.filter((p) => p.manpowerId === manpowerId && p.project === project);
    if (entries.length === 0) return true;
    return entries.some((e) => e.isActive);
  };
  const [spType, setSpType] = useState<'SP 1' | 'SP 2' | 'SP 3' | 'Blacklist'>('SP 1');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [authorizedBy, setAuthorizedBy] = useState('Diana Putiri (HR Manager)');

  // Selected Letter for Detailed Formal Modal View
  const [selectedLetter, setSelectedLetter] = useState<WarningLetter | null>(null);

  // Notification Toast State
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const isHrOrAdmin = role === 'Super Admin' || role === 'HR & Payroll Mgr';

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleCreateSP = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManpowerId || !reason.trim()) {
      triggerNotification('Semua data wajib diisi!', 'error');
      return;
    }

    const manpower = manpowerList.find(m => m.id === selectedManpowerId);
    if (!manpower) {
      triggerNotification('Manpower tidak ditemukan!', 'error');
      return;
    }

    // Generate unique formal letter number
    const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const dateObj = new Date(issueDate);
    const monthIndex = dateObj.getMonth();
    const year = dateObj.getFullYear();
    const romanMonth = romanMonths[monthIndex];
    const randNum = Math.floor(100 + Math.random() * 900);
    const idPrefix = spType === 'Blacklist' ? 'BLK' : 'SP';
    const generatedLetterId = `${idPrefix}-${randNum}/HRD-OP/${romanMonth}/${year}`;

    const newSP: WarningLetter = {
      id: generatedLetterId,
      manpowerId: manpower.id,
      manpowerName: manpower.name,
      project: manpower.project,
      role: manpower.role,
      type: spType,
      dateIssued: issueDate,
      reason: reason.trim(),
      status: 'Aktif',
      notes: notes.trim() || undefined,
      authorizedBy: authorizedBy.trim() || 'HR Department'
    };

    setWarningLetters([newSP, ...warningLetters]);

    // Kirim juga ke backend biar beneran kesimpen ke database.
    api.post('/api/warning-letters', {
      letterId: newSP.id,
      employeeId: newSP.manpowerId,
      employeeName: newSP.manpowerName,
      project: newSP.project,
      role: newSP.role,
      type: newSP.type,
      dateIssued: newSP.dateIssued,
      reason: newSP.reason,
      status: newSP.status,
      notes: newSP.notes || null,
      authorizedBy: newSP.authorizedBy,
    }).catch((err) => {
      console.error('Gagal simpan Surat Peringatan ke backend:', err);
      setWarningLetters((prev) => prev.filter((l) => l.id !== newSP.id));
      alert(`Gagal menyimpan Surat Peringatan ke database: ${err.message}\n\nData TIDAK tersimpan.`);
    });
    
    // Reset Form
    setShowAddForm(false);
    setSelectedManpowerId('');
    setSpType('SP 1');
    setIssueDate(new Date().toISOString().split('T')[0]);
    setReason('');
    setNotes('');
    
    triggerNotification(
      spType === 'Blacklist'
        ? `${manpower.name} berhasil ditetapkan sebagai Blacklist!`
        : `Surat Peringatan ${spType} berhasil diterbitkan untuk ${manpower.name}!`
    );
  };

  const handleUpdateStatus = (id: string, nextStatus: 'Aktif' | 'Selesai' | 'Batal') => {
    const before = warningLetters.find((l) => l.id === id);
    setWarningLetters(prev => prev.map(letter => {
      if (letter.id === id) {
        return { ...letter, status: nextStatus };
      }
      return letter;
    }));
    api.put(`/api/warning-letters/${id}`, { status: nextStatus }).catch((err) => {
      console.error('Gagal update status Surat Peringatan ke backend:', err);
      if (before) setWarningLetters((prev) => prev.map((l) => (l.id === id ? before : l)));
      alert(`Gagal menyimpan perubahan status ke database: ${err.message}`);
      return;
    });
    triggerNotification(`Status Surat Peringatan diubah menjadi ${nextStatus}.`);
  };

  const handleDeleteSP = async (id: string) => {
    if (await askConfirm('Apakah kamu yakin mau menghapus surat peringatan ini secara permanen dari sistem?', { title: 'Hapus Surat Peringatan', danger: true })) {
      const before = warningLetters.find((l) => l.id === id);
      setWarningLetters(prev => prev.filter(letter => letter.id !== id));
      api.delete(`/api/warning-letters/${id}`).catch((err) => {
        console.error('Gagal hapus Surat Peringatan di backend:', err);
        if (before) setWarningLetters((prev) => [before, ...prev]);
        alert(`Gagal menghapus dari database: ${err.message}\n\nData dikembalikan ke tampilan.`);
      });
      triggerNotification('Surat Peringatan berhasil dihapus dari sistem.');
    }
  };

  // Filter lists
  const filteredLetters = warningLetters.filter(letter => {
    const matchesSearch = letter.manpowerName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          letter.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          letter.manpowerId.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'Semua' || letter.type === typeFilter;
    const matchesStatus = statusFilter === 'Semua' || letter.status === statusFilter;
    const matchesProject = projectFilter === 'Semua' || letter.project === projectFilter;
    return matchesSearch && matchesType && matchesStatus && matchesProject;
  });

  const availableProjects = Array.from(new Set(manpowerList.map(m => m.project)));

  // Render basic Overview Card
  if (!detailed) {
    const activeCount = warningLetters.filter(l => l.status === 'Aktif').length;
    const sp1Count = warningLetters.filter(l => l.status === 'Aktif' && l.type === 'SP 1').length;
    const sp2sp3Count = warningLetters.filter(l => l.status === 'Aktif' && (l.type === 'SP 2' || l.type === 'SP 3')).length;
    const blacklistCount = warningLetters.filter(l => l.status === 'Aktif' && l.type === 'Blacklist').length;

    return (
      <Card className="col-span-1 md:col-span-2 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                Surat Peringatan (SP)
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Ringkasan Disiplin Manpower</span>
            </div>
            {onNavigate && (
              <button 
                onClick={onNavigate}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
              >
                Kelola Semua &rarr;
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">SP Aktif</p>
              <h3 className="text-lg font-bold text-rose-600">{activeCount}</h3>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Level SP 1</p>
              <h3 className="text-lg font-bold text-amber-500">{sp1Count}</h3>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">SP 2 & SP 3</p>
              <h3 className="text-lg font-bold text-red-600">{sp2sp3Count}</h3>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Blacklist</p>
              <h3 className="text-lg font-bold text-slate-900">{blacklistCount}</h3>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Warning Letter Terakhir</p>
            {warningLetters.slice(0, 3).map((letter) => (
              <div 
                key={letter.id} 
                className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-100 text-xs hover:bg-slate-100/50 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setEmployeeDetailTarget(letter.manpowerId)} className="hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer"><span className="font-bold text-slate-800">{letter.manpowerName}</span></button>
                    <span className={cn(
                      "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase",
                      letter.type === 'SP 1' ? "bg-amber-100 text-amber-700" :
                      letter.type === 'SP 2' ? "bg-orange-100 text-orange-700" :
                      letter.type === 'SP 3' ? "bg-rose-100 text-rose-700" :
                      "bg-slate-900 text-white"
                    )}>
                      {letter.type}
                    </span>
                    <span className={cn(
                      "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase",
                      letter.status === 'Aktif' ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                    )}>
                      {letter.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate max-w-[200px] sm:max-w-[320px]">
                    {letter.reason}
                  </p>
                </div>
                <div className="text-right text-[10px] text-slate-400 font-mono">
                  {letter.dateIssued}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    );
  }

  // Render Detailed HR Manager CRUD View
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

      {/* Main Details Card */}
      <Card className="col-span-1 md:col-span-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
          <div>
            <CardTitle className="mb-0 flex items-center gap-2 text-lg">
              <ShieldAlert className="w-5 h-5 text-rose-500" />
              Sistem Manajemen Surat Peringatan (Warning Letters)
            </CardTitle>
            <span className="text-xs text-slate-400 font-mono uppercase mt-0.5 block">
              Penerbitan, Pelacakan Kepatuhan, dan Arsip Disiplin Manpower
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isHrOrAdmin && (
              <button
                onClick={() => setShowAddForm(!showAddForm)}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" />
                {showAddForm ? 'Batal' : 'Terbitkan SP Baru'}
              </button>
            )}
          </div>
        </div>

        {/* Create Warning Letter Form (Collapsible) */}
        {showAddForm && isHrOrAdmin && (
          <form onSubmit={handleCreateSP} className="bg-slate-50 border border-slate-200/80 p-4 rounded-xl mb-6 text-xs space-y-4 max-w-2xl mx-auto shadow-inner">
            <div className="border-b border-slate-200 pb-2">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 text-[11px]">
                <FileText className="w-3.5 h-3.5 text-blue-500" />
                Formulir Penerbitan Surat Peringatan
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Pilih Karyawan Manpower *
                </label>
                <select 
                  required
                  value={selectedManpowerId}
                  onChange={(e) => setSelectedManpowerId(e.target.value)}
                  className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-700 cursor-pointer"
                >
                  <option value="">-- Pilih Karyawan --</option>
                  {manpowerList.filter(m => !filterProject || filterProject === 'Semua' || (m.project === filterProject && isActiveInProject(m.id, filterProject))).map(m => (
                    <option key={m.id} value={m.id}>{m.name} - ID: {m.id} ({m.role} - {m.project})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Tingkat Peringatan *
                </label>
                <select 
                  required
                  value={spType}
                  onChange={(e) => setSpType(e.target.value as 'SP 1' | 'SP 2' | 'SP 3' | 'Blacklist')}
                  className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-700 cursor-pointer"
                >
                  <option value="SP 1">SP 1 (Surat Peringatan Pertama - Berlaku 6 Bulan)</option>
                  <option value="SP 2">SP 2 (Surat Peringatan Kedua - Berlaku 6 Bulan)</option>
                  <option value="SP 3">SP 3 (Surat Peringatan Terakhir / Peninjauan Pemutusan Hubungan Kerja)</option>
                  <option value="Blacklist">Blacklist (Pemutusan Permanen - Tidak Dapat Dipekerjakan Kembali)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Tanggal Terbit *
                </label>
                <input 
                  type="date"
                  required
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-700"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Pejabat yang Menandatangani *
                </label>
                <input 
                  type="text"
                  required
                  value={authorizedBy}
                  onChange={(e) => setAuthorizedBy(e.target.value)}
                  className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-700"
                  placeholder="Diana Putiri (HR Manager)"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Alasan Tindakan Disiplin (Pelanggaran) *
              </label>
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
                placeholder="Tuliskan detail pelanggaran secara konkret (contoh: Tidak hadir 3 hari berturut-turut tanpa izin)"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Catatan Perbaikan / Tindakan Korektif (Opsional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full bg-white border border-slate-200 text-xs rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700"
                placeholder="Tindakan korektif yang diharapkan (contoh: Mengikuti briefing K3 dan melapor ke Koordinator Site setiap pagi)"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button 
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300 transition-colors"
              >
                Batal
              </button>
              <button 
                type="submit"
                className="px-4 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 transition-colors"
              >
                Menerbitkan Surat
              </button>
            </div>
          </form>
        )}

        {/* Filter and Search Bar */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex flex-col md:flex-row gap-3 mb-6">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input 
              type="text"
              placeholder="Cari berdasarkan nama karyawan, ID, nomor SP..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 text-xs rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 shrink-0">
            {/* Level Filter */}
            <div className="flex items-center space-x-2 bg-white px-2 py-1.5 rounded-lg border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Tingkat:</span>
              <select 
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="bg-transparent border-0 text-xs focus:ring-0 font-bold text-slate-700 cursor-pointer"
              >
                <option value="Semua">Semua</option>
                <option value="SP 1">SP 1</option>
                <option value="SP 2">SP 2</option>
                <option value="SP 3">SP 3</option>
                <option value="Blacklist">Blacklist</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center space-x-2 bg-white px-2 py-1.5 rounded-lg border border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Status:</span>
              <select 
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent border-0 text-xs focus:ring-0 font-bold text-slate-700 cursor-pointer"
              >
                <option value="Semua">Semua</option>
                <option value="Aktif">Aktif</option>
                <option value="Selesai">Selesai</option>
                <option value="Batal">Batal</option>
              </select>
            </div>

            {/* Project Filter */}
            {!filterProject && (
              <div className="col-span-2 sm:col-span-1 flex items-center space-x-2 bg-white px-2 py-1.5 rounded-lg border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Site:</span>
                <select 
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="bg-transparent border-0 text-xs focus:ring-0 font-bold text-slate-700 cursor-pointer max-w-[120px] truncate"
                >
                  <option value="Semua">Semua</option>
                  {availableProjects.map(proj => (
                    <option key={proj} value={proj}>{proj}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Warning Letters Table / Grid */}
        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-3">ID Surat SP</th>
                <th className="px-4 py-3">Nama Karyawan</th>
                <th className="px-4 py-3">Site / Proyek</th>
                <th className="px-4 py-3">Tingkat</th>
                <th className="px-4 py-3">Tanggal Terbit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi Tindakan</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {filteredLetters.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-semibold bg-slate-50/50">
                    Tidak ada arsip Surat Peringatan yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              ) : (
                filteredLetters.map((letter) => (
                  <tr key={letter.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-700 truncate max-w-[150px]" title={letter.id}>
                      {letter.id}
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <button onClick={() => setEmployeeDetailTarget(letter.manpowerId)} className="font-bold text-slate-900 block hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{letter.manpowerName}</button>
                        <span className="text-[10px] text-slate-400 font-mono">ID: {letter.manpowerId} &bull; {letter.role}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-semibold">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {letter.project}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "text-[10px] px-2 py-0.5 rounded font-bold uppercase",
                        letter.type === 'SP 1' ? "bg-amber-100 text-amber-700 border border-amber-200" :
                        letter.type === 'SP 2' ? "bg-orange-100 text-orange-700 border border-orange-200" :
                        letter.type === 'SP 3' ? "bg-rose-100 text-rose-700 border border-rose-200" :
                        "bg-slate-900 text-white border border-slate-900"
                      )}>
                        {letter.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {letter.dateIssued}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase inline-flex items-center gap-1",
                        letter.status === 'Aktif' ? "bg-emerald-100 text-emerald-700" :
                        letter.status === 'Selesai' ? "bg-slate-100 text-slate-600" :
                        "bg-red-100 text-red-700"
                      )}>
                        <span className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          letter.status === 'Aktif' ? "bg-emerald-500 animate-pulse" :
                          letter.status === 'Selesai' ? "bg-slate-400" : "bg-red-500"
                        )} />
                        {letter.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Preview / Print formal document */}
                        <button
                          onClick={() => setSelectedLetter(letter)}
                          title="Cetak & Pratinjau Dokumen Formal"
                          className="p-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Status controllers for HR Managers */}
                        {isHrOrAdmin && (
                          <>
                            {letter.status === 'Aktif' && (
                              <button
                                onClick={() => handleUpdateStatus(letter.id, 'Selesai')}
                                title="Selesaikan SP (Telah Selesai Masa Berlaku)"
                                className="p-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded transition-colors"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                            
                            {letter.status === 'Aktif' && (
                              <button
                                onClick={() => handleUpdateStatus(letter.id, 'Batal')}
                                title="Batalkan SP"
                                className="p-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded transition-colors"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteSP(letter.id)}
                              title="Hapus SP"
                              className="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* FORMAL WARNING LETTER MODAL PREVIEW (Printable) */}
      {selectedLetter && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full flex flex-col h-[90vh]">
            {/* Modal Header Controls */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50 rounded-t-xl">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-800">Pratinjau Dokumen Surat Peringatan</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const printContents = document.getElementById('printable-warning-letter')?.innerHTML;
                    const originalContents = document.body.innerHTML;
                    
                    if (printContents) {
                      const printWindow = window.open('', '_blank');
                      if (printWindow) {
                        printWindow.document.write(`
                          <html>
                            <head>
                              <title>Cetak Surat Peringatan - ${escapeHtml(selectedLetter.manpowerName)}</title>
                              <style>
                                body { font-family: 'Inter', sans-serif; padding: 40px; color: #334155; line-height: 1.6; }
                                .border-double-custom { border-bottom: 4px double #000; padding-bottom: 8px; margin-bottom: 24px; }
                                .text-center { text-align: center; }
                                .font-bold { font-weight: bold; }
                                .font-mono { font-family: monospace; }
                                .text-lg { font-size: 1.125rem; }
                                .mb-4 { margin-bottom: 1rem; }
                                .mb-6 { margin-bottom: 1.5rem; }
                                .mt-8 { margin-top: 2rem; }
                                .w-full { width: 100%; }
                                .table-custom { border-collapse: collapse; margin-top: 15px; margin-bottom: 15px; }
                                .table-custom td { padding: 6px; }
                                .signature-box { display: flex; justify-content: space-between; margin-top: 60px; }
                                .sig-col { text-align: center; width: 45%; }
                                .sig-line { border-top: 1px solid #000; margin-top: 80px; font-weight: bold; }
                                @media print {
                                  body { padding: 0; }
                                  button { display: none; }
                                }
                              </style>
                            </head>
                            <body>
                              ${printContents}
                            </body>
                          </html>
                        `);
                        printWindow.document.close();
                        printWindow.focus();
                        printWindow.print();
                      }
                    }
                  }}
                  className="flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Dokumen
                </button>
                <button
                  onClick={() => setSelectedLetter(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Printable Formal Letter Content Area */}
            <div className="flex-1 overflow-y-auto p-8" id="printable-warning-letter">
              <div className="max-w-xl mx-auto bg-white">
                {/* Company Header (Formal Letterhead) */}
                <div className="text-center border-b-4 border-double border-slate-900 pb-4 mb-6">
                  <h2 className="text-lg font-bold tracking-tight text-slate-950 uppercase">PT MULTI OUTSOURCING PROFESSIONAL</h2>
                  <p className="text-[10px] text-slate-500 font-medium">Gedung Executive Suite No. 42, Kuningan Raya, Jakarta Selatan, 12940</p>
                  <p className="text-[9px] text-slate-400 font-mono">Telp: (021) 5092-4112 &bull; Fax: (021) 5092-4113 &bull; Email: hrd@mopf-outsourcing.co.id</p>
                </div>

                {/* Letter Title */}
                <div className="text-center mb-6">
                  <h3 className="text-md font-bold text-slate-900 underline tracking-wider uppercase">
                    {selectedLetter.type === 'SP 1' ? 'SURAT PERINGATAN KESATU (SP-1)' :
                     selectedLetter.type === 'SP 2' ? 'SURAT PERINGATAN KEDUA (SP-2)' :
                     selectedLetter.type === 'SP 3' ? 'SURAT PERINGATAN KETIGA / TERAKHIR (SP-3)' :
                     'SURAT PENETAPAN BLACKLIST (PEMUTUSAN HUBUNGAN KERJA PERMANEN)'}
                  </h3>
                  <p className="text-xs font-mono text-slate-600 mt-1">Nomor: {selectedLetter.id}</p>
                </div>

                {/* Opening statement */}
                <p className="text-xs text-slate-700 leading-relaxed mb-4">
                  Surat Peringatan ini diterbitkan oleh Departemen Sumber Daya Manusia (HRD) PT Multi Outsourcing Professional yang ditujukan kepada karyawan berikut:
                </p>

                {/* Employee details table */}
                <table className="w-full text-xs text-slate-700 border-collapse mb-6">
                  <tbody>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-slate-500 w-1/3">Nama Lengkap</td>
                      <td className="py-1.5 text-slate-900 font-bold">: {selectedLetter.manpowerName}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-slate-500">Nomor Registrasi (ID)</td>
                      <td className="py-1.5 font-mono text-slate-900">: {selectedLetter.manpowerId}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-slate-500">Jabatan / Posisi</td>
                      <td className="py-1.5 text-slate-900">: {selectedLetter.role}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-slate-500">Lokasi Penempatan (Site)</td>
                      <td className="py-1.5 text-slate-900">: {selectedLetter.project}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-slate-500">Tanggal Terbit</td>
                      <td className="py-1.5 font-mono text-slate-900">: {selectedLetter.dateIssued}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Violation description */}
                <div className="space-y-3 mb-6">
                  <p className="text-xs text-slate-700 leading-relaxed">
                    <strong>Dasar Penindakan:</strong><br />
                    Berdasarkan laporan harian koordinator site dan rekap absensi aktual, karyawan bersangkutan terbukti melakukan tindakan indisipliner / pelanggaran tata tertib kerja sebagai berikut:
                  </p>
                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-100 text-xs text-slate-800 font-medium italic">
                    "{selectedLetter.reason}"
                  </div>
                </div>

                {/* Corrective action / validity */}
                <div className="space-y-3 mb-6 text-xs text-slate-700 leading-relaxed">
                  <p>
                    <strong>Tindakan Korektif & Tindak Lanjut:</strong><br />
                    Karyawan diwajibkan melakukan tindakan perbaikan segera:
                  </p>
                  <ul className="list-disc pl-5 space-y-1 bg-slate-50/50 p-3 rounded-lg border border-dashed border-slate-200">
                    {selectedLetter.notes ? (
                      <li>{selectedLetter.notes}</li>
                    ) : (
                      <li>Memperbaiki kedisiplinan dan menjaga kepatuhan jam kerja di site proyek terkait.</li>
                    )}
                    <li>Menunjukkan perubahan sikap kerja yang signifikan dalam masa pemantauan.</li>
                  </ul>
                  <p className="text-[11px] text-slate-500 mt-2 italic">
                    {selectedLetter.type === 'Blacklist' ? (
                      <>* Catatan: Penetapan Blacklist ini bersifat permanen. Karyawan yang bersangkutan tidak dapat dipekerjakan kembali di lingkungan perusahaan maupun jaringan mitra kerja PT Multi Outsourcing Professional dalam bentuk apa pun.</>
                    ) : (
                      <>* Catatan: Surat Peringatan ini memiliki masa berlaku selama 6 (enam) bulan terhitung sejak tanggal diterbitkannya surat ini. Apabila di kemudian hari karyawan bersangkutan melakukan pelanggaran serupa atau jenis pelanggaran lainnya selama masa berlaku surat peringatan ini masih aktif, perusahaan akan langsung menjatuhkan sanksi yang lebih berat berupa {selectedLetter.type === 'SP 1' ? 'SP-2' : selectedLetter.type === 'SP 2' ? 'SP-3' : 'Pemutusan Hubungan Kerja (PHK) / Blacklist'}.</>
                    )}
                  </p>
                </div>

                {/* Closing signature block */}
                <div className="flex justify-between mt-12 text-xs text-slate-800">
                  <div className="text-center w-2/5">
                    <p className="text-[10px] text-slate-500">Jakarta, {selectedLetter.dateIssued}</p>
                    <p className="font-bold mt-1">Diterima Oleh,</p>
                    <div className="h-20 border-b border-slate-400 mt-4 mx-4"></div>
                    <p className="font-bold mt-2 truncate">{selectedLetter.manpowerName}</p>
                    <p className="text-[10px] text-slate-400">Karyawan</p>
                  </div>

                  <div className="text-center w-2/5">
                    <p className="text-[10px] text-slate-500">&nbsp;</p>
                    <p className="font-bold mt-1">Dikeluarkan Oleh,</p>
                    <div className="h-20 border-b border-slate-400 mt-4 mx-4 flex items-center justify-center">
                      <span className="text-[9px] font-bold text-slate-300 tracking-widest uppercase border border-dashed border-slate-200 p-1 rounded font-mono">HR DEPT STAMP</span>
                    </div>
                    <p className="font-bold mt-2 truncate">{selectedLetter.authorizedBy}</p>
                    <p className="text-[10px] text-slate-400">Manajemen Personalia</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="flex justify-end bg-slate-50 px-6 py-4 border-t border-slate-200 rounded-b-xl">
              <button
                onClick={() => setSelectedLetter(null)}
                className="px-4 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 text-xs transition-colors"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}