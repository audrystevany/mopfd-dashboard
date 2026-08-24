import React, { useState } from 'react';
import {
  ArrowLeft, HeartPulse, CheckCircle2, XCircle, AlertTriangle, X, ClipboardCheck, Search
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role, FitToWorkEntry } from '../types';

// ============================================================================
// Fit to Work - checklist kriteria medis yang MENGGUGURKAN kelayakan kerja.
// PENTING: logikanya kebalik dari checklist biasa - kalau SATU SAJA kriteria
// di bawah ini dicentang (artinya kondisi itu ADA pada karyawan), maka dia
// otomatis dinyatakan TIDAK FIT TO WORK. Kalau semua kosong (tidak ada
// satupun kriteria yang berlaku), baru dinyatakan Fit to Work.
// Disimpan di AppContext (bukan state lokal) supaya status Fit to Work bisa
// dibaca juga dari Database Karyawan.
// ============================================================================

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY_STR = toDateStr(new Date());

interface ChecklistItem { key: string; label: string }
interface ChecklistCategory { category: string; items: ChecklistItem[] }

const CHECKLIST_CATEGORIES: ChecklistCategory[] = [
  {
    category: 'Sistem Kardiovaskular & Sirkulasi',
    items: [
      { key: 'hipertensi_berat', label: 'Hipertensi berat (>160/100 mmHg)' },
      { key: 'hipotensi_berat', label: 'Hipotensi berat atau bergejala pingsan' },
      { key: 'aritmia', label: 'Gangguan irama jantung (aritmia)' },
      { key: 'riwayat_jantung_stroke', label: 'Riwayat serangan jantung atau stroke baru/belum stabil' },
      { key: 'gagal_jantung', label: 'Gagal jantung kronis' },
    ],
  },
  {
    category: 'Sistem Saraf & Neurologi',
    items: [
      { key: 'kejang_epilepsi', label: 'Riwayat kejang, epilepsi, atau pingsan mendadak (syncope)' },
      { key: 'vertigo', label: 'Riwayat vertigo atau gangguan sistem vestibular (keseimbangan)' },
      { key: 'tremor', label: 'Tremor berat atau gangguan fungsi motorik' },
      { key: 'migrain_kronis', label: 'Migrain kronis yang melumpuhkan' },
    ],
  },
  {
    category: 'Sistem Pernapasan',
    items: [
      { key: 'asma_akut', label: 'Asma akut atau sering kambuh' },
      { key: 'ppok', label: 'Penyakit Paru Obstruktif Kronis (PPOK)' },
      { key: 'sleep_apnea', label: 'Sleep apnea berat (risiko sering tertidur mendadak)' },
      { key: 'fungsi_paru_buruk', label: 'Penurunan fungsi paru berat (hasil spirometri buruk)' },
    ],
  },
  {
    category: 'Sistem Metabolik & Organ Dalam',
    items: [
      { key: 'diabetes_tidak_terkontrol', label: 'Diabetes tidak terkontrol atau hipoglikemia berulang' },
      { key: 'anemia_berat', label: 'Anemia berat (kadar Hb sangat rendah)' },
      { key: 'ginjal_hati_lanjut', label: 'Penyakit ginjal atau hati tahap lanjut' },
      { key: 'hernia_aktif', label: 'Hernia aktif (inguinalis/umbilikalis)' },
      { key: 'batu_ginjal_akut', label: 'Batu ginjal akut (kolik renal)' },
    ],
  },
  {
    category: 'Penglihatan & Pendengaran',
    items: [
      { key: 'penglihatan_berat', label: 'Gangguan penglihatan berat (visus buruk tanpa koreksi)' },
      { key: 'buta_warna_total', label: 'Buta warna total' },
      { key: 'night_blindness', label: 'Gangguan penglihatan malam (night blindness)' },
      { key: 'gangguan_pendengaran', label: 'Gangguan pendengaran berat atau tuli' },
    ],
  },
  {
    category: 'Penyakit Menular & Infeksi Akut',
    items: [
      { key: 'tb_aktif', label: 'Tuberkulosis (TB Paru) aktif' },
      { key: 'hepatitis_a_aktif', label: 'Hepatitis A aktif' },
      { key: 'kulit_menular_aktif', label: 'Penyakit kulit menular aktif' },
      { key: 'demam_infeksi_akut', label: 'Demam tinggi atau infeksi akut saat pemeriksaan' },
    ],
  },
  {
    category: 'Muskuloskeletal (Otot & Tulang)',
    items: [
      { key: 'hnp', label: 'Saraf terjepit (HNP) atau kelainan tulang belakang berat' },
      { key: 'keterbatasan_sendi', label: 'Keterbatasan gerak sendi utama (bahu, lutut, pinggul)' },
      { key: 'patah_tulang_belum_sembuh', label: 'Patah tulang yang belum menyembuh sempurna' },
      { key: 'kelemahan_otot_kronis', label: 'Kelemahan otot kronis' },
    ],
  },
  {
    category: 'Zat, Obat-obatan & Kesehatan Mental',
    items: [
      { key: 'napza_positif', label: 'Hasil tes positif NAPZA' },
      { key: 'alkohol_melebihi_batas', label: 'Kadar alkohol melebihi batas toleransi' },
      { key: 'obat_rutin_kantuk', label: 'Konsumsi obat resep rutin yang menyebabkan kantuk/refleks lambat' },
      { key: 'depresi_kecemasan_psikosis', label: 'Depresi berat, kecemasan ekstrem, atau psikosis aktif' },
      { key: 'insomnia_kronis_berat', label: 'Insomnia kronis berat yang menurunkan konsentrasi' },
    ],
  },
  {
    category: 'Kondisi & Risiko Lingkungan Khusus',
    items: [
      { key: 'klaustrofobia', label: 'Klaustrofobia (takut ruang sempit)' },
      { key: 'akrofobia_berat', label: 'Akrofobia berat (takut ketinggian)' },
      { key: 'alergi_berat_anafilaksis', label: 'Riwayat alergi berat (anafilaksis) terhadap zat/bahan kimia kerja' },
      { key: 'obesitas_morbid', label: 'Obesitas morbid (BMI > 40) yang membatasi penggunaan APD atau evakuasi' },
      { key: 'kehamilan_risiko_tinggi', label: 'Kehamilan risiko tinggi (khusus area radiasi/bahan kimia berbahaya)' },
    ],
  },
];

const ALL_ITEMS: ChecklistItem[] = CHECKLIST_CATEGORIES.flatMap((c) => c.items);

// Diekspor supaya widget lain (mis. Database Karyawan) bisa nampilin label yang
// proper, bukan raw key, waktu nunjukin kriteria mana yang bikin karyawan Tidak Fit.
export const FIT_TO_WORK_ITEM_LABELS: Record<string, string> = Object.fromEntries(
  ALL_ITEMS.map((c) => [c.key, c.label])
);

interface ChecklistDraft {
  items: Record<string, boolean>;
  notes: string;
  checkedBy: string;
}

const emptyDraft = (): ChecklistDraft => ({
  items: Object.fromEntries(ALL_ITEMS.map((c) => [c.key, false])),
  notes: '',
  checkedBy: '',
});

// Fit hanya kalau TIDAK ADA satupun kriteria yang dicentang
const computeIsFit = (items: Record<string, boolean>): boolean => ALL_ITEMS.every((c) => !items[c.key]);

export function FitToWorkWidget({ role }: { role: Role }) {
  const { manpowerList, fitToWorkRecords, setFitToWorkRecords, setEmployeeDetailTarget } = useAppContext();

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  // Tanggal dikunci ke hari ini - tetap dipakai sebagai penanda kapan
  // pemeriksaan dilakukan, cuma nggak lagi bisa dipilih dari tampilan.
  const selectedDate = TODAY_STR;
  const [searchNama, setSearchNama] = useState('');
  const [modalEmployeeId, setModalEmployeeId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ChecklistDraft>(emptyDraft());

  const availableProjects = Array.from(new Set(manpowerList.map((m) => m.project)));
  const projectManpower = selectedProject
    ? manpowerList.filter((m) =>
        m.project === selectedProject &&
        (searchNama.trim() === '' ||
          m.name.toLowerCase().includes(searchNama.trim().toLowerCase()) ||
          m.role.toLowerCase().includes(searchNama.trim().toLowerCase()))
      )
    : [];

  const getEntry = (employeeId: string): FitToWorkEntry | null =>
    fitToWorkRecords.find((r) => r.manpowerId === employeeId && r.date === selectedDate) || null;

  const openModal = (employeeId: string) => {
    const existing = getEntry(employeeId);
    setDraft(existing ? { items: { ...existing.items }, notes: existing.notes, checkedBy: existing.checkedBy } : emptyDraft());
    setModalEmployeeId(employeeId);
  };

  const saveDraft = () => {
    if (!modalEmployeeId) return;
    const isFit = computeIsFit(draft.items);
    const newEntry: FitToWorkEntry = {
      id: `FTW-${modalEmployeeId}-${selectedDate}`,
      manpowerId: modalEmployeeId,
      date: selectedDate,
      items: draft.items,
      notes: draft.notes,
      checkedBy: draft.checkedBy,
      isFit,
    };
    const alreadyExists = fitToWorkRecords.some((r) => r.manpowerId === modalEmployeeId && r.date === selectedDate);
    setFitToWorkRecords((prev) => {
      const idx = prev.findIndex((r) => r.manpowerId === modalEmployeeId && r.date === selectedDate);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = newEntry;
        return next;
      }
      return [newEntry, ...prev];
    });

    const payload = {
      entryId: newEntry.id,
      employeeId: newEntry.manpowerId,
      date: newEntry.date,
      items: newEntry.items,
      notes: newEntry.notes,
      checkedBy: newEntry.checkedBy,
      isFit: newEntry.isFit,
    };
    if (alreadyExists) {
      api.put(`/api/fit-to-work/${newEntry.id}`, payload).catch(() => console.warn('Gagal update Fit to Work ke backend.'));
    } else {
      api.post('/api/fit-to-work', payload).catch(() => console.warn('Gagal simpan Fit to Work baru ke backend - data cuma ada di tampilan ini, hilang kalau di-refresh.'));
    }

    setModalEmployeeId(null);
  };

  const modalEmployee = manpowerList.find((m) => m.id === modalEmployeeId) || null;

  // Ringkasan hari ini
  const summary = projectManpower.reduce(
    (acc, m) => {
      const entry = getEntry(m.id);
      if (!entry) acc.belum++;
      else if (entry.isFit) acc.fit++;
      else acc.tidakFit++;
      return acc;
    },
    { fit: 0, tidakFit: 0, belum: 0 }
  );

  const checkedCount = ALL_ITEMS.filter((c) => draft.items[c.key]).length;

  return (
    <div className="space-y-6">
      {selectedProject === null ? (
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="mb-0 flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-rose-500" />
                Fit to Work
              </CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Checklist Kelayakan Kerja Harian - Pilih Proyek</span>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Proyek</th>
                  <th className="py-3 px-4 text-center">Total Karyawan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {availableProjects.map((p) => {
                  const count = manpowerList.filter((m) => m.project === p).length;
                  return (
                    <tr key={p} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800">{p}</td>
                      <td className="py-3 px-4 text-center font-bold text-slate-700">{count} org</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => { setSelectedProject(p); setSearchNama(''); }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                        >
                          Lihat Checklist
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="mb-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <button
                onClick={() => setSelectedProject(null)}
                className="flex items-center gap-1 text-[10px] text-slate-500 font-bold hover:text-slate-900 transition-colors mb-2"
              >
                <ArrowLeft className="w-3 h-3" />
                Kembali ke Daftar Proyek
              </button>
              <CardTitle className="mb-0">Fit to Work - {selectedProject}</CardTitle>
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Checklist Kriteria Medis yang Menggugurkan Kelayakan Kerja</span>
            </div>
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchNama}
                onChange={(e) => setSearchNama(e.target.value)}
                placeholder="Cari nama karyawan..."
                className="bg-slate-50 border border-slate-200 text-xs rounded-lg pl-8 pr-3 py-1.5 w-56 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
              />
            </div>
          </div>

          {/* Ringkasan */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
              <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">Fit to Work</span>
              <span className="text-lg font-bold text-emerald-700">{summary.fit}</span>
            </div>
            <div className="bg-rose-50 border border-rose-100 rounded-xl p-3">
              <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider block">Tidak Fit</span>
              <span className="text-lg font-bold text-rose-700">{summary.tidakFit}</span>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Belum Diisi</span>
              <span className="text-lg font-bold text-slate-700">{summary.belum}</span>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Nama</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {projectManpower.length === 0 ? (
                  <tr><td colSpan={4} className="py-10 text-center text-slate-400">Belum ada karyawan di proyek ini.</td></tr>
                ) : (
                  projectManpower.map((m) => {
                    const entry = getEntry(m.id);
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800"><button onClick={() => setEmployeeDetailTarget(m.id)} className="hover:text-blue-600 hover:underline transition-colors text-left cursor-pointer">{m.name}</button></td>
                        <td className="py-3 px-4 text-slate-600">{m.role}</td>
                        <td className="py-3 px-4 text-center">
                          {!entry ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-slate-100 text-slate-500">
                              <AlertTriangle className="w-3 h-3" /> Belum Diisi
                            </span>
                          ) : entry.isFit ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Fit to Work
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                              <XCircle className="w-3 h-3" /> Tidak Fit ({ALL_ITEMS.filter((c) => entry.items[c.key]).length} kriteria)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openModal(m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                          >
                            <ClipboardCheck className="w-3 h-3" /> {entry ? 'Ubah Checklist' : 'Isi Checklist'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* MODAL CHECKLIST */}
      {modalEmployee && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto shadow-xl flex flex-col">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100 shrink-0">
              <div>
                <h2 className="font-bold text-base text-slate-800">{modalEmployee.name}</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{modalEmployee.role} &middot; {selectedDate}</span>
              </div>
              <button onClick={() => setModalEmployeeId(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-4 shrink-0">
              <span className="text-[10px] text-slate-400 font-medium block">
                Centang kriteria yang <span className="font-bold text-rose-600">SEDANG DIALAMI</span> karyawan ini. Kalau ada satu saja yang dicentang, otomatis <span className="font-bold text-rose-600">Tidak Fit to Work</span>.
              </span>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {CHECKLIST_CATEGORIES.map((cat) => (
                <div key={cat.category}>
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100 pb-1.5 mb-2">
                    {cat.category}
                  </h4>
                  <div className="space-y-1.5">
                    {cat.items.map((c) => (
                      <label
                        key={c.key}
                        className={cn(
                          "flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors",
                          draft.items[c.key] ? "bg-rose-50 border-rose-200" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={draft.items[c.key] || false}
                          onChange={(e) => setDraft((d) => ({ ...d, items: { ...d.items, [c.key]: e.target.checked } }))}
                          className="w-4 h-4 mt-0.5 accent-rose-600 cursor-pointer shrink-0"
                        />
                        <span className={cn("text-xs font-medium", draft.items[c.key] ? "text-rose-800" : "text-slate-700")}>{c.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Catatan (Opsional)</label>
                <textarea
                  value={draft.notes}
                  onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  placeholder="Mis. detail kondisi, tindak lanjut yang diperlukan..."
                  rows={2}
                  className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Diperiksa Oleh</label>
                <input
                  type="text"
                  value={draft.checkedBy}
                  onChange={(e) => setDraft((d) => ({ ...d, checkedBy: e.target.value }))}
                  placeholder="Nama Safety Officer / Supervisor"
                  className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className={cn(
                "rounded-lg px-3 py-2.5 text-xs font-bold flex items-center gap-2 sticky bottom-0",
                checkedCount === 0 ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
              )}>
                {checkedCount === 0 ? (
                  <><CheckCircle2 className="w-4 h-4" /> Hasil: Fit to Work - tidak ada kriteria yang dicentang</>
                ) : (
                  <><XCircle className="w-4 h-4" /> Hasil: Tidak Fit to Work - {checkedCount} kriteria dicentang</>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl shrink-0">
              <button
                onClick={() => setModalEmployeeId(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors"
              >
                Batal
              </button>
              <button
                onClick={saveDraft}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                Simpan Checklist
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}