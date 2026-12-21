import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Edit2, Trash2, X, ImagePlus, ChevronLeft, ChevronRight, Gavel, FileSpreadsheet } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { SanctionImport } from './SanctionImport';
import { Role, Sanction } from '../types';
import {
  ADMIN_SANCTION_OPTIONS, CATEGORY_OPTIONS, DIVISION_OPTIONS,
  compressImage, formatRp, formatSanctionDate, levelBadgeClass, normalizeLevel, sortSanctions,
} from '../lib/sanction';

// ============================================================================
// Sanksi Manpower (Pusat Operasional -> Sanksi). Kolomnya ngikutin sheet
// "Sanksi Manpower": Project, Nama, NIK, Posisi, Tanggal Sanksi, Findings
// Category, Kronologi, Lampiran (foto), Sanksi Administratif, Sanksi Denda,
// Divisi - plus Status (Aktif/Selesai/Batal) kayak Surat Peringatan.
//
// - Selalu diurutin tanggal sanksi TERBARU di atas, jadi sanksi yang telat
//   diinput (tanggalnya mundur) otomatis masuk ke posisi yang bener.
// - Filter Periode: semua waktu / per bulan / per tahun / rentang tanggal.
// - Sanksi yang Aktif muncul di kolom Status Database Karyawan, lengkap
//   dengan alasannya (beda dari SP yang cuma tampil jenisnya).
// - Orangnya boleh dipilih dari Database Karyawan (otomatis nyambung) atau
//   diketik manual (mis. blacklist orang luar) - nyambungnya lewat NIK.
// ============================================================================

const toTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const MAX_LAMPIRAN = 5;
// Batas ukuran file foto ASLI yang boleh dipilih. Setelah itu fotonya tetap
// dikompres lagi (biasanya jadi ~150-300 KB) sebelum masuk database.
const MAX_FILE_MB = 2;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

type PeriodMode = 'semua' | 'bulan' | 'tahun' | 'rentang';

interface PersonRow {
  key: string;
  employeeId: string; // "" = input manual (orang di luar Database Karyawan)
  name: string;
  nik: string;
  position: string;
  project: string;
}

const emptyPerson = (): PersonRow => ({ key: `P-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, employeeId: '', name: '', nik: '', position: '', project: '' });

interface SanctionForm {
  date: string;
  category: string;
  chronology: string;
  adminSanction: string;
  fine: string;
  division: string;
  status: Sanction['status'];
}

const emptyForm = (): SanctionForm => ({ date: toTodayStr(), category: '', chronology: '', adminSanction: '', fine: '', division: '', status: 'Aktif' });

export function SanctionWidget({ role }: { role: Role }) {
  const { sanctions, setSanctions, employees, manpowerList, projectHistory, availableProjects, availableRoles, setEmployeeDetailTarget } = useAppContext();
  const askConfirm = useConfirm();
  const { showToast } = useToast();

  // ---- Filter ----
  const [search, setSearch] = useState('');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('semua');
  const [month, setMonth] = useState(toTodayStr().slice(0, 7));
  const [year, setYear] = useState(toTodayStr().slice(0, 4));
  const [rangeFrom, setRangeFrom] = useState('');
  const [rangeTo, setRangeTo] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('Semua');
  const [sanctionFilter, setSanctionFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');

  const years = useMemo(() => {
    const set = new Set(sanctions.map((s) => s.date.slice(0, 4)).filter(Boolean));
    set.add(toTodayStr().slice(0, 4));
    return Array.from(set).sort().reverse();
  }, [sanctions]);

  const inPeriod = (date: string) => {
    if (periodMode === 'bulan') return date.startsWith(month);
    if (periodMode === 'tahun') return date.startsWith(year);
    if (periodMode === 'rentang') return (!rangeFrom || date >= rangeFrom) && (!rangeTo || date <= rangeTo);
    return true;
  };

  const filtered = sortSanctions(sanctions).filter((s) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [s.name, s.nik, s.project, s.position, s.chronology, s.category].some((v) => (v || '').toLowerCase().includes(q));
    return matchesSearch
      && inPeriod(s.date)
      && (divisionFilter === 'Semua' || (s.division || '') === divisionFilter)
      && (sanctionFilter === 'Semua' || normalizeLevel(s.adminSanction) === sanctionFilter)
      && (statusFilter === 'Semua' || s.status === statusFilter);
  });

  const totalFine = filtered.reduce((sum, s) => sum + (s.fine || 0), 0);
  const countByLevel = ADMIN_SANCTION_OPTIONS
    .map((lv) => ({ lv, n: filtered.filter((s) => normalizeLevel(s.adminSanction) === lv).length }))
    .filter((x) => x.n > 0);

  // ---- Foto lampiran: diambil terpisah (nggak ikut daftar sanksi biar
  // ringan), di-cache per sanksi + jumlah fotonya.
  const [attachments, setAttachments] = useState<Record<string, string[]>>({});
  const cacheKey = (s: Pick<Sanction, 'id' | 'attachmentCount'>) => `${s.id}|${s.attachmentCount}`;
  useEffect(() => {
    filtered
      .filter((s) => s.attachmentCount > 0 && !(cacheKey(s) in attachments))
      .forEach((s) => {
        const key = cacheKey(s);
        setAttachments((prev) => (key in prev ? prev : { ...prev, [key]: [] }));
        api.get(`/api/sanctions/${encodeURIComponent(s.id)}/attachments`)
          .then((rows: { dataUrl: string }[]) => setAttachments((prev) => ({ ...prev, [key]: rows.map((r) => r.dataUrl) })))
          .catch((err) => console.error('Gagal ambil lampiran sanksi:', err));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered.map((s) => cacheKey(s)).join(',')]);

  const [viewer, setViewer] = useState<{ images: string[]; index: number } | null>(null);
  const [showImport, setShowImport] = useState(false);

  // ---- Form tambah/edit ----
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SanctionForm>(emptyForm());
  const [people, setPeople] = useState<PersonRow[]>([emptyPerson()]);
  const [formImages, setFormImages] = useState<string[]>([]);
  const [imagesDirty, setImagesDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const sortedEmployees = useMemo(() => [...employees].sort((a, b) => a.fullName.localeCompare(b.fullName)), [employees]);

  // Pilih orang dari Database Karyawan -> isi otomatis Nama, NIK, Posisi
  // (jabatan di Basis Data Payroll) & Project (penugasan yang lagi aktif).
  const pickEmployee = (key: string, employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    const mp = manpowerList.find((m) => m.id === employeeId);
    const activeProject = projectHistory.find((p) => p.manpowerId === employeeId && p.isActive)?.project;
    setPeople((prev) => prev.map((p) => (p.key !== key ? p : emp
      ? { ...p, employeeId, name: emp.fullName, nik: emp.nik, position: mp?.role || p.position, project: activeProject || mp?.project || p.project }
      : { ...p, employeeId: '' })));
  };
  const updatePerson = (key: string, patch: Partial<PersonRow>) => setPeople((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setPeople([emptyPerson()]);
    setFormImages([]);
    setImagesDirty(false);
    setShowForm(true);
  };

  const openEdit = (s: Sanction) => {
    setEditingId(s.id);
    setForm({ date: s.date, category: s.category, chronology: s.chronology, adminSanction: s.adminSanction, fine: s.fine ? String(s.fine) : '', division: s.division || '', status: s.status });
    setPeople([{ key: 'edit', employeeId: s.manpowerId || '', name: s.name, nik: s.nik || '', position: s.position || '', project: s.project }]);
    setImagesDirty(false);
    const cached = attachments[cacheKey(s)];
    setFormImages(cached && cached.length === s.attachmentCount ? cached : []);
    if (s.attachmentCount > 0 && !(cached && cached.length === s.attachmentCount)) {
      api.get(`/api/sanctions/${encodeURIComponent(s.id)}/attachments`)
        .then((rows: { dataUrl: string }[]) => setFormImages(rows.map((r) => r.dataUrl)))
        .catch((err) => console.error('Gagal ambil lampiran sanksi:', err));
    }
    setShowForm(true);
  };

  const handlePickImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = MAX_LAMPIRAN - formImages.length;
    if (room <= 0) { showToast(`Maksimal ${MAX_LAMPIRAN} foto lampiran.`, 'warning'); return; }
    const all = Array.from(files);
    const notImage = all.filter((f) => !f.type.startsWith('image/'));
    const tooBig = all.filter((f) => f.type.startsWith('image/') && f.size > MAX_FILE_BYTES);
    const valid = all.filter((f) => f.type.startsWith('image/') && f.size <= MAX_FILE_BYTES);
    if (notImage.length > 0) showToast(`Bukan file gambar, dilewati: ${notImage.map((f) => f.name).join(', ')}`, 'warning', 5000);
    if (tooBig.length > 0) {
      const list = tooBig.map((f) => `${f.name} (${(f.size / 1024 / 1024).toFixed(1)} MB)`).join(', ');
      showToast(`Foto lebih dari ${MAX_FILE_MB} MB tidak bisa diupload: ${list}`, 'error', 6000);
    }
    if (valid.length === 0) return;
    try {
      const picked = valid.slice(0, room);
      const compressed = await Promise.all(picked.map((f) => compressImage(f)));
      setFormImages((prev) => [...prev, ...compressed]);
      setImagesDirty(true);
      if (valid.length > room) showToast(`Cuma ${room} foto pertama yang ditambahkan (maks ${MAX_LAMPIRAN}).`, 'warning');
    } catch (err: any) {
      showToast(err.message || 'Gagal memproses foto.', 'error');
    }
  };

  const toPayload = (id: string, p: PersonRow) => ({
    sanctionId: id,
    employeeId: p.employeeId || null,
    name: p.name.trim(),
    nik: p.nik.trim() || null,
    project: p.project.trim(),
    position: p.position.trim() || null,
    date: form.date,
    category: form.category.trim(),
    chronology: form.chronology.trim(),
    adminSanction: form.adminSanction.trim(),
    fine: form.fine ? parseInt(form.fine) : null,
    division: form.division.trim() || null,
    status: form.status,
  });

  const fromResponse = (x: any): Sanction => ({
    id: x.sanctionId, manpowerId: x.employeeId ?? null, name: x.name, nik: x.nik ?? null, project: x.project,
    position: x.position ?? null, date: x.date, category: x.category, chronology: x.chronology,
    adminSanction: x.adminSanction, fine: x.fine ?? null, division: x.division ?? null, status: x.status,
    attachmentCount: x.attachmentCount || 0, createdBy: x.createdBy ?? null, createdAt: x.createdAt,
  });

  const handleSave = async () => {
    if (!form.date || !form.category.trim() || !form.chronology.trim() || !form.adminSanction.trim()) {
      showToast('Lengkapi Tanggal, Findings Category, Kronologi, dan Sanksi Administratif.', 'warning');
      return;
    }
    const invalid = people.find((p) => !p.name.trim() || !p.project.trim());
    if (invalid) {
      showToast('Tiap orang wajib diisi Nama dan Project.', 'warning');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const body: any = toPayload(editingId, people[0]);
        if (imagesDirty) body.attachments = formImages;
        const saved = fromResponse(await api.put(`/api/sanctions/${encodeURIComponent(editingId)}`, body));
        setSanctions((prev) => prev.map((s) => (s.id === editingId ? saved : s)));
        if (imagesDirty) setAttachments((prev) => ({ ...prev, [cacheKey(saved)]: formImages }));
        showToast('Sanksi berhasil diperbarui.');
      } else {
        // Satu kejadian bisa kena beberapa orang sekaligus -> 1 baris per orang.
        const results: Sanction[] = [];
        for (const [i, p] of people.entries()) {
          const id = `SNK-${Date.now()}-${i}`;
          const saved = fromResponse(await api.post('/api/sanctions', { ...toPayload(id, p), attachments: formImages }));
          results.push(saved);
          setAttachments((prev) => ({ ...prev, [cacheKey(saved)]: formImages }));
        }
        setSanctions((prev) => [...results, ...prev]);
        showToast(results.length > 1 ? `${results.length} sanksi berhasil ditambahkan.` : 'Sanksi berhasil ditambahkan.');
      }
      setShowForm(false);
    } catch (err: any) {
      console.error('Gagal simpan sanksi:', err);
      showToast(`GAGAL menyimpan ke database: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = (s: Sanction, status: Sanction['status']) => {
    const before = s.status;
    setSanctions((prev) => prev.map((x) => (x.id === s.id ? { ...x, status } : x)));
    api.put(`/api/sanctions/${encodeURIComponent(s.id)}`, { status }).catch((err) => {
      console.error('Gagal ubah status sanksi:', err);
      setSanctions((prev) => prev.map((x) => (x.id === s.id ? { ...x, status: before } : x)));
      showToast(`GAGAL ubah status: ${err.message}`, 'error');
    });
  };

  const handleDelete = async (s: Sanction) => {
    if (!(await askConfirm(`Hapus sanksi ${normalizeLevel(s.adminSanction)} untuk ${s.name} (${formatSanctionDate(s.date)})?\n\nTindakan ini tidak bisa dibatalkan.`, { title: 'Hapus Sanksi', danger: true }))) return;
    setSanctions((prev) => prev.filter((x) => x.id !== s.id));
    api.delete(`/api/sanctions/${encodeURIComponent(s.id)}`).catch((err) => {
      if (err?.message?.includes('(404)')) return;
      console.error('Gagal hapus sanksi:', err);
      setSanctions((prev) => [s, ...prev]);
      showToast(`GAGAL menghapus dari database: ${err.message}`, 'error');
    });
  };

  const inputClass = "w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700";
  const labelClass = "text-[10px] font-bold text-slate-500 uppercase tracking-wider";
  const filterClass = "bg-white border border-slate-200 text-slate-600 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold cursor-pointer";

  return (
    <Card>
      <div className="mb-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="mb-0 flex items-center gap-2"><Gavel className="w-4 h-4 text-rose-600" /> Sanksi Manpower</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Diurutkan dari tanggal sanksi terbaru</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImport(true)} className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Import Excel
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Sanksi
          </button>
        </div>
      </div>
      {showImport && <SanctionImport onClose={() => setShowImport(false)} />}

      {/* Filter: periode, pencarian, divisi, jenis sanksi, status */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIK, project, kronologi..."
            className="pl-9 pr-3 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
          />
        </div>
        <select value={periodMode} onChange={(e) => setPeriodMode(e.target.value as PeriodMode)} className={filterClass}>
          <option value="semua">Semua Periode</option>
          <option value="bulan">Per Bulan</option>
          <option value="tahun">Per Tahun</option>
          <option value="rentang">Rentang Tanggal</option>
        </select>
        {periodMode === 'bulan' && <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={filterClass} />}
        {periodMode === 'tahun' && (
          <select value={year} onChange={(e) => setYear(e.target.value)} className={filterClass}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
        {periodMode === 'rentang' && (
          <span className="flex items-center gap-1">
            <input type="date" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} className={filterClass} />
            <span className="text-[10px] text-slate-400 font-bold">s/d</span>
            <input type="date" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} className={filterClass} />
          </span>
        )}
        <select value={divisionFilter} onChange={(e) => setDivisionFilter(e.target.value)} className={filterClass}>
          <option value="Semua">Semua Divisi</option>
          {Array.from(new Set([...DIVISION_OPTIONS, ...sanctions.map((s) => s.division || '').filter(Boolean)])).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={sanctionFilter} onChange={(e) => setSanctionFilter(e.target.value)} className={filterClass}>
          <option value="Semua">Semua Sanksi</option>
          {ADMIN_SANCTION_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={filterClass}>
          <option value="Semua">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Selesai">Selesai</option>
          <option value="Batal">Batal</option>
        </select>
      </div>

      {/* Ringkasan periode terpilih */}
      <div className="flex flex-wrap items-center gap-2 mb-4 text-[11px] font-bold text-slate-600">
        <span className="px-2.5 py-1 rounded-lg bg-slate-100">{filtered.length} sanksi</span>
        {countByLevel.map(({ lv, n }) => (
          <span key={lv} className={levelBadgeClass(lv)}>{lv}: {n}</span>
        ))}
        <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-100">Total Denda: {totalFine ? formatRp(totalFine) : 'Rp0'}</span>
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-3 text-center">No</th>
              <th className="py-3 px-3">Project</th>
              <th className="py-3 px-3">Nama</th>
              <th className="py-3 px-3">NIK</th>
              <th className="py-3 px-3">Posisi</th>
              <th className="py-3 px-3 whitespace-nowrap">Tanggal Sanksi</th>
              <th className="py-3 px-3">Findings Category</th>
              <th className="py-3 px-3 min-w-[220px]">Kronologi</th>
              <th className="py-3 px-3">Lampiran</th>
              <th className="py-3 px-3">Sanksi Administratif</th>
              <th className="py-3 px-3 text-right">Sanksi Denda</th>
              <th className="py-3 px-3">Divisi</th>
              <th className="py-3 px-3 text-center">Status</th>
              <th className="py-3 px-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={14} className="py-10 text-center text-slate-400 text-xs">
                  {sanctions.length === 0 ? 'Belum ada data sanksi. Klik "Tambah Sanksi" untuk mulai mencatat.' : 'Tidak ada sanksi yang cocok dengan filter/periode ini.'}
                </td>
              </tr>
            ) : filtered.map((s, idx) => {
              const imgs = attachments[cacheKey(s)] || [];
              const linked = !!s.manpowerId && employees.some((e) => e.id === s.manpowerId);
              return (
                <tr key={s.id} className={cn("hover:bg-slate-50/50 transition-colors align-top", s.status !== 'Aktif' && "opacity-60")}>
                  <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                  <td className="py-2.5 px-3 font-bold text-slate-700 whitespace-nowrap">{s.project}</td>
                  <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                    {linked ? (
                      <button onClick={() => setEmployeeDetailTarget(s.manpowerId!)} className="text-slate-800 hover:text-blue-600 hover:underline text-left">{s.name}</button>
                    ) : (
                      <span className="text-slate-800">{s.name}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500">{s.nik || '-'}</td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{s.position || '-'}</td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap font-mono">{formatSanctionDate(s.date)}</td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{s.category}</td>
                  <td className="py-2.5 px-3 text-slate-700 leading-relaxed whitespace-pre-line">{s.chronology}</td>
                  <td className="py-2.5 px-3">
                    {s.attachmentCount === 0 ? (
                      <span className="text-slate-300">N/A</span>
                    ) : imgs.length === 0 ? (
                      <span className="text-[10px] text-slate-400">Memuat...</span>
                    ) : (
                      <div className="flex gap-1">
                        {imgs.slice(0, 2).map((src, i) => (
                          <button key={i} onClick={() => setViewer({ images: imgs, index: i })} className="relative shrink-0">
                            <img src={src} alt={`Lampiran ${i + 1}`} className="w-14 h-14 object-cover rounded border border-slate-200 hover:ring-2 hover:ring-blue-400" />
                            {i === 1 && imgs.length > 2 && (
                              <span className="absolute inset-0 bg-slate-900/50 text-white text-[10px] font-bold rounded flex items-center justify-center">+{imgs.length - 2}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3"><span className={levelBadgeClass(s.adminSanction)}>{s.adminSanction}</span></td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">{formatRp(s.fine)}</td>
                  <td className="py-2.5 px-3 text-slate-600">{s.division || '-'}</td>
                  <td className="py-2.5 px-3 text-center">
                    <select
                      value={s.status}
                      onChange={(e) => handleStatusChange(s, e.target.value as Sanction['status'])}
                      className={cn(
                        "px-2 py-1 rounded text-[10px] font-bold border-none focus:ring-2 focus:ring-blue-500 cursor-pointer outline-none",
                        s.status === 'Aktif' && "bg-rose-100 text-rose-700",
                        s.status === 'Selesai' && "bg-slate-200 text-slate-600",
                        s.status === 'Batal' && "bg-slate-100 text-slate-400"
                      )}
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Selesai">Selesai</option>
                      <option value="Batal">Batal</option>
                    </select>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => openEdit(s)} className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors" title="Edit">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(s)} className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors" title="Hapus">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between mt-3 text-[11px] text-slate-400 font-mono font-medium">
        <span>Menampilkan {filtered.length} dari {sanctions.length} sanksi</span>
        <span>Sanksi berstatus Aktif tampil di kolom Status Database Karyawan</span>
      </div>

      {/* ================= Form Tambah / Edit ================= */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">{editingId ? 'Edit Sanksi' : 'Tambah Sanksi'}</h2>
                <p className="text-[11px] text-slate-400 mt-1 max-w-lg leading-relaxed">
                  {editingId
                    ? 'Ubah data sanksi ini.'
                    : 'Satu kejadian bisa untuk beberapa orang sekaligus - tiap orang jadi satu baris sanksi. Tanggal boleh tanggal lampau (sanksi yang telat dicatat tetap masuk urutan yang benar).'}
                </p>
              </div>
              <button onClick={() => setShowForm(false)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* 1. Orang yang kena sanksi */}
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                  <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">1. Manpower yang Dikenakan Sanksi</h3>
                  {!editingId && (
                    <button onClick={() => setPeople((prev) => [...prev, emptyPerson()])} className="flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:text-blue-800">
                      <Plus className="w-3 h-3" /> Tambah Orang
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {people.map((p, i) => (
                    <div key={p.key} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold text-slate-400">Orang {i + 1}</span>
                        {people.length > 1 && (
                          <button onClick={() => setPeople((prev) => prev.filter((x) => x.key !== p.key))} className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded" title="Hapus orang ini">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <label className={labelClass}>Pilih dari Database Karyawan</label>
                          <select value={p.employeeId} onChange={(e) => pickEmployee(p.key, e.target.value)} className={cn(inputClass, "bg-white cursor-pointer")}>
                            <option value="">— Input manual (tidak ada di Database Karyawan) —</option>
                            {sortedEmployees.map((e) => <option key={e.id} value={e.id}>{e.fullName} — {e.nik}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Nama <span className="text-rose-500">*</span></label>
                          <input value={p.name} onChange={(e) => updatePerson(p.key, { name: e.target.value })} className={cn(inputClass, "bg-white")} placeholder="Nama sesuai KTP" />
                        </div>
                        <div>
                          <label className={labelClass}>NIK</label>
                          <input value={p.nik} maxLength={16} onChange={(e) => updatePerson(p.key, { nik: e.target.value.replace(/\D/g, '') })} className={cn(inputClass, "bg-white font-mono")} placeholder="16 digit NIK" />
                        </div>
                        <div>
                          <label className={labelClass}>Posisi</label>
                          <input list="sanksi-posisi" value={p.position} onChange={(e) => updatePerson(p.key, { position: e.target.value })} className={cn(inputClass, "bg-white")} placeholder="Helper, Teknisi, ..." />
                        </div>
                        <div>
                          <label className={labelClass}>Project <span className="text-rose-500">*</span></label>
                          <input list="sanksi-project" value={p.project} onChange={(e) => updatePerson(p.key, { project: e.target.value })} className={cn(inputClass, "bg-white")} placeholder="Kode/nama project" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <datalist id="sanksi-posisi">{availableRoles.map((r) => <option key={r} value={r} />)}</datalist>
                <datalist id="sanksi-project">{availableProjects.map((r) => <option key={r} value={r} />)}</datalist>
              </div>

              {/* 2. Detail sanksi */}
              <div>
                <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider border-b border-slate-100 pb-2 mb-3">2. Detail Sanksi</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Tanggal Sanksi <span className="text-rose-500">*</span></label>
                    <input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Findings Category <span className="text-rose-500">*</span></label>
                    <input list="sanksi-category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className={inputClass} placeholder="General Work / WAH / Criminal" />
                    <datalist id="sanksi-category">{CATEGORY_OPTIONS.map((c) => <option key={c} value={c} />)}</datalist>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Kronologi <span className="text-rose-500">*</span></label>
                    <textarea rows={3} value={form.chronology} onChange={(e) => setForm((f) => ({ ...f, chronology: e.target.value }))} className={cn(inputClass, "resize-none")} placeholder="Ceritakan kejadiannya..." />
                  </div>
                  <div>
                    <label className={labelClass}>Sanksi Administratif <span className="text-rose-500">*</span></label>
                    <input list="sanksi-admin" value={form.adminSanction} onChange={(e) => setForm((f) => ({ ...f, adminSanction: e.target.value }))} className={inputClass} placeholder="Teguran Tertulis / SP1 / PHK / Blacklist" />
                    <datalist id="sanksi-admin">{ADMIN_SANCTION_OPTIONS.map((c) => <option key={c} value={c} />)}</datalist>
                  </div>
                  <div>
                    <label className={labelClass}>Sanksi Denda (Rp)</label>
                    <CurrencyInput value={form.fine} onChange={(v) => setForm((f) => ({ ...f, fine: v }))} className={inputClass} placeholder="Kosongkan kalau tidak ada" />
                  </div>
                  <div>
                    <label className={labelClass}>Divisi</label>
                    <input list="sanksi-divisi" value={form.division} onChange={(e) => setForm((f) => ({ ...f, division: e.target.value }))} className={inputClass} placeholder="EPC / Service" />
                    <datalist id="sanksi-divisi">{DIVISION_OPTIONS.map((c) => <option key={c} value={c} />)}</datalist>
                  </div>
                  <div>
                    <label className={labelClass}>Status</label>
                    <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as Sanction['status'] }))} className={cn(inputClass, "cursor-pointer")}>
                      <option value="Aktif">Aktif (tampil di Database Karyawan)</option>
                      <option value="Selesai">Selesai</option>
                      <option value="Batal">Batal</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 3. Lampiran */}
              <div>
                <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider border-b border-slate-100 pb-2 mb-3">
                  3. Lampiran Foto <span className="text-slate-400 normal-case font-normal">(opsional, maks {MAX_LAMPIRAN} foto, tiap foto maks {MAX_FILE_MB} MB)</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {formImages.map((src, i) => (
                    <div key={i} className="relative">
                      <img src={src} alt={`Lampiran ${i + 1}`} className="w-24 h-24 object-cover rounded-lg border border-slate-200" />
                      <button
                        onClick={() => { setFormImages((prev) => prev.filter((_, j) => j !== i)); setImagesDirty(true); }}
                        className="absolute -top-1.5 -right-1.5 p-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow"
                        title="Hapus foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {formImages.length < MAX_LAMPIRAN && (
                    <label className="w-24 h-24 flex flex-col items-center justify-center gap-1 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-lg text-slate-400 hover:text-blue-600 cursor-pointer transition-colors">
                      <ImagePlus className="w-5 h-5" />
                      <span className="text-[10px] font-bold">Tambah Foto</span>
                      <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { handlePickImages(e.target.files); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
                {!editingId && people.length > 1 && formImages.length > 0 && (
                  <p className="text-[10px] text-slate-400 mt-2">Foto yang sama dilampirkan ke sanksi semua orang di atas.</p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors">
                Batal
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : people.length > 1 ? `Simpan ${people.length} Sanksi` : 'Simpan Sanksi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= Lihat foto lampiran ================= */}
      {viewer && (
        <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center z-[60] p-4" onClick={() => setViewer(null)}>
          <div className="relative max-w-4xl w-full flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <img src={viewer.images[viewer.index]} alt="Lampiran" className="max-h-[85vh] max-w-full rounded-lg shadow-2xl" />
            <button onClick={() => setViewer(null)} className="absolute top-2 right-2 p-1.5 bg-white/90 hover:bg-white rounded-full text-slate-700" title="Tutup">
              <X className="w-4 h-4" />
            </button>
            {viewer.images.length > 1 && (
              <>
                <button
                  onClick={() => setViewer((v) => v && { ...v, index: (v.index - 1 + v.images.length) % v.images.length })}
                  className="absolute left-2 p-2 bg-white/90 hover:bg-white rounded-full text-slate-700"
                  title="Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewer((v) => v && { ...v, index: (v.index + 1) % v.images.length })}
                  className="absolute right-2 p-2 bg-white/90 hover:bg-white rounded-full text-slate-700"
                  title="Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="absolute bottom-2 px-2 py-0.5 bg-slate-900/70 text-white text-[10px] font-bold rounded">
                  {viewer.index + 1} / {viewer.images.length}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
