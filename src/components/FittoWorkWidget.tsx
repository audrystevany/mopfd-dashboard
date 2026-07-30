import React, { useState } from 'react';
import {
  ArrowLeft, HeartPulse, CheckCircle2, XCircle, AlertTriangle, X, ClipboardCheck
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role } from '../types';

// ============================================================================
// Fit to Work - checklist kelayakan fisik/kesehatan sebelum mulai kerja,
// diisi per-karyawan per-tanggal. Terpisah dari status Hadir/Cuti (Absensi),
// karena orang bisa "Hadir" tapi tetap harus lolos checklist ini dulu sebelum
// diizinkan bekerja hari itu.
// ============================================================================

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY_STR = toDateStr(new Date());

const CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: 'sehat', label: 'Kondisi fisik sehat, tidak sedang sakit' },
  { key: 'istirahat', label: 'Sudah cukup istirahat (tidur minimal 6 jam)' },
  { key: 'bebasAlkohol', label: 'Tidak dalam pengaruh alkohol / NAPZA' },
  { key: 'stabilEmosi', label: 'Kondisi emosi stabil, tidak sedang stres berat' },
  { key: 'apdLengkap', label: 'APD (Alat Pelindung Diri) lengkap & layak pakai' },
  { key: 'obatKantuk', label: 'Tidak sedang mengonsumsi obat yang menyebabkan kantuk' },
  { key: 'pahamInstruksi', label: 'Memahami instruksi kerja & potensi bahaya hari ini' },
];

interface ChecklistEntry {
  items: Record<string, boolean>;
  notes: string;
  checkedBy: string;
  filled: boolean; // sudah pernah disimpan atau belum
}

const emptyEntry = (): ChecklistEntry => ({
  items: Object.fromEntries(CHECKLIST_ITEMS.map((c) => [c.key, false])),
  notes: '',
  checkedBy: '',
  filled: false,
});

export function FitToWorkWidget({ role }: { role: Role }) {
  const { manpowerList } = useAppContext();

  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(TODAY_STR);
  const [entries, setEntries] = useState<Record<string, ChecklistEntry>>({}); // key = `${employeeId}|${date}`
  const [modalEmployeeId, setModalEmployeeId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ChecklistEntry>(emptyEntry());

  const availableProjects = Array.from(new Set(manpowerList.map((m) => m.project)));
  const projectManpower = selectedProject ? manpowerList.filter((m) => m.project === selectedProject) : [];

  const getEntryKey = (employeeId: string) => `${employeeId}|${selectedDate}`;
  const getEntry = (employeeId: string): ChecklistEntry => entries[getEntryKey(employeeId)] || emptyEntry();

  const isFit = (entry: ChecklistEntry) => entry.filled && CHECKLIST_ITEMS.every((c) => entry.items[c.key]);

  const openModal = (employeeId: string) => {
    const existing = entries[getEntryKey(employeeId)];
    setDraft(existing ? { ...existing } : emptyEntry());
    setModalEmployeeId(employeeId);
  };

  const saveDraft = () => {
    if (!modalEmployeeId) return;
    setEntries((prev) => ({ ...prev, [getEntryKey(modalEmployeeId)]: { ...draft, filled: true } }));
    setModalEmployeeId(null);
  };

  const modalEmployee = manpowerList.find((m) => m.id === modalEmployeeId) || null;

  // Ringkasan hari ini
  const summary = projectManpower.reduce(
    (acc, m) => {
      const entry = getEntry(m.id);
      if (!entry.filled) acc.belum++;
      else if (isFit(entry)) acc.fit++;
      else acc.tidakFit++;
      return acc;
    },
    { fit: 0, tidakFit: 0, belum: 0 }
  );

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
                          onClick={() => { setSelectedProject(p); setSelectedDate(TODAY_STR); }}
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
              <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Checklist Kelayakan Kerja Harian</span>
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
            />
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
                    const fit = isFit(entry);
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800">{m.name}</td>
                        <td className="py-3 px-4 text-slate-600">{m.role}</td>
                        <td className="py-3 px-4 text-center">
                          {!entry.filled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-slate-100 text-slate-500">
                              <AlertTriangle className="w-3 h-3" /> Belum Diisi
                            </span>
                          ) : fit ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Fit to Work
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                              <XCircle className="w-3 h-3" /> Tidak Fit
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => openModal(m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded text-[10px] font-bold hover:bg-slate-800 transition-colors"
                          >
                            <ClipboardCheck className="w-3 h-3" /> {entry.filled ? 'Ubah Checklist' : 'Isi Checklist'}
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
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[85vh] overflow-y-auto shadow-xl flex flex-col">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100 shrink-0">
              <div>
                <h2 className="font-bold text-base text-slate-800">{modalEmployee.name}</h2>
                <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">{modalEmployee.role} &middot; {selectedDate}</span>
              </div>
              <button onClick={() => setModalEmployeeId(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-2">
                {CHECKLIST_ITEMS.map((c) => (
                  <label
                    key={c.key}
                    className={cn(
                      "flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors",
                      draft.items[c.key] ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-200"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={draft.items[c.key] || false}
                      onChange={(e) => setDraft((d) => ({ ...d, items: { ...d.items, [c.key]: e.target.checked } }))}
                      className="w-4 h-4 mt-0.5 accent-emerald-600 cursor-pointer shrink-0"
                    />
                    <span className="text-xs font-medium text-slate-700">{c.label}</span>
                  </label>
                ))}
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Catatan (Opsional)</label>
                <textarea
                  value={draft.notes}
                  onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  placeholder="Mis. keluhan kesehatan, tindak lanjut yang diperlukan..."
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
                "rounded-lg px-3 py-2.5 text-xs font-bold flex items-center gap-2",
                CHECKLIST_ITEMS.every((c) => draft.items[c.key]) ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
              )}>
                {CHECKLIST_ITEMS.every((c) => draft.items[c.key]) ? (
                  <><CheckCircle2 className="w-4 h-4" /> Hasil: Fit to Work</>
                ) : (
                  <><XCircle className="w-4 h-4" /> Hasil: Tidak Fit - belum semua kriteria terpenuhi</>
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