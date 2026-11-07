import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useAppContext } from '../store';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { CurrencyInput } from './CurrencyInput';
import { RateHistoryEntry, SalaryHistoryEntry, Role } from '../types';
import { useConfirm } from '../context/ConfirmContext';

// ============================================================================
// Kelola Periode Rate - dipakai bareng di EmployeeDetailModal & Gaji Harian
// (tab Rate). Beda dari kartu edit sebelumnya: SEMUA di sini tabel/list biasa,
// TIDAK ada popup/kartu melayang - tambah = form inline di atas tabel (sama
// kayak "Tambah Periode" di Database Karyawan), edit = baris itu sendiri
// berubah jadi input (sama kayak "Edit Periode" di Database Karyawan), tidak
// ada elemen lain yang muncul di tempat lain.
//
// Setiap periode boleh diisi Project (dropdown, isi dari project yang pernah/
// sedang ditempati karyawan ini) atau dibiarkan "Default" (project kosong -
// berlaku kalau belum ada rate khusus utk project itu). Effective From/To
// WAJIB diisi (bukan cuma "mulai hari ini, tanpa batas") - histori penuh,
// bisa buat rate yang sudah lewat maupun yang akan datang.
//
// Prop `project` (opsional) = mode PER PROJECT (dipakai di Modul Proyek -> tab
// Gaji & Posisi): list cuma nampilin periode project itu, dropdown Project
// disembunyiin, dan tiap tambah/edit otomatis kesimpen ke project itu. Absensi
// & payroll baca rate lewat rateResolver pakai project yang sama, jadi
// langsung nyambung.
//
// Periode project juga punya POSISI (jabatan). Satu orang boleh punya >1
// posisi di project yang sama, masing-masing dengan gaji sendiri - tanggalnya
// cuma nggak boleh tabrakan sesama project + posisi yang SAMA.
// ============================================================================

// PENTING: tanggal LOKAL, bukan toISOString() (UTC) - biar nggak jadi
// "kemarin" kalau dipanggil malem hari WIB.
const toTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface PeriodeFormState {
  project: string; // "" = Default
  position: string; // "" = tanpa posisi (cuma boleh utk periode Default)
  effectiveFrom: string;
  effectiveTo: string;
  dailyRate: string;
  standbyRate: string;
  overtimeRate: string;
  allowance: string;
  basicSalary: string;
}

const emptyForm = (project = ''): PeriodeFormState => ({
  project, position: '', effectiveFrom: '', effectiveTo: '',
  dailyRate: '', standbyRate: '', overtimeRate: '', allowance: '', basicSalary: '',
});

export function RatePeriodManager({ employeeId, role, project: fixedProject }: { employeeId: string; role: Role; project?: string }) {
  const {
    employees, setEmployees, manpowerList, setManpowerList,
    projectHistory, rateHistory, setRateHistory, salaryHistory, setSalaryHistory,
    availableRoles,
  } = useAppContext();
  const askConfirm = useConfirm();

  const emp = employees.find((e) => e.id === employeeId);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState<PeriodeFormState>(emptyForm(fixedProject));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<PeriodeFormState>(emptyForm(fixedProject));

  if (!emp || !emp.employeeType) {
    return <p className="text-[11px] text-slate-400">Tipe Karyawan (Harian/Bulanan) belum diisi - lengkapi dulu di Database Karyawan.</p>;
  }
  const isBulanan = emp.employeeType === 'Bulanan';

  const knownProjects = Array.from(new Set(projectHistory.filter((p) => p.manpowerId === employeeId).map((p) => p.project)));

  const list = (isBulanan
    ? salaryHistory.filter((s) => s.manpowerId === employeeId)
    : rateHistory.filter((r) => r.manpowerId === employeeId)
  )
    .filter((p) => !fixedProject || p.project === fixedProject)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  const setForm = editingId ? setEditForm : setAddForm;
  const form = editingId ? editForm : addForm;

  const startEdit = (p: RateHistoryEntry | SalaryHistoryEntry) => {
    setShowAdd(false);
    setEditingId(p.id);
    setEditForm({
      project: fixedProject || p.project || '',
      position: p.position || '',
      effectiveFrom: p.effectiveFrom,
      effectiveTo: p.effectiveTo || '',
      dailyRate: !isBulanan ? String((p as RateHistoryEntry).dailyRate) : '',
      standbyRate: String(p.standbyRate || 0),
      overtimeRate: String(p.overtimeRate || 0),
      allowance: String(p.allowance || 0),
      basicSalary: isBulanan ? String((p as SalaryHistoryEntry).amount) : '',
    });
  };

  const validate = (f: PeriodeFormState, excludeId?: string) => {
    if (!f.effectiveFrom || !f.effectiveTo) return 'Isi tanggal Dari dan Sampai.';
    if (f.effectiveTo < f.effectiveFrom) return 'Tanggal Sampai nggak boleh sebelum Dari.';
    if (f.project && !f.position.trim()) return 'Isi Posisi dulu.';
    if (isBulanan && !f.basicSalary) return 'Isi nominal Gaji Pokok.';
    // Overlap dicek HANYA sesama periode di project + posisi yang SAMA
    // (termasuk Default) - Project A boleh tumpang tindih tanggal sama
    // Project B, dan posisi Welder boleh tumpang tindih sama posisi Helper
    // di project yang sama, itu independen.
    const position = f.project ? f.position.trim() : '';
    const sameSlot = list.filter((p) => (p.project || '') === f.project && (p.position || '') === position && p.id !== excludeId);
    const overlap = sameSlot.find((p) => f.effectiveFrom <= (p.effectiveTo || '9999-12-31') && f.effectiveTo >= p.effectiveFrom);
    if (overlap) return `Tabrakan sama periode ${overlap.effectiveFrom} - ${overlap.effectiveTo || 'sekarang'} di ${f.project || 'Default'}${position ? ` (${position})` : ''}.`;
    return null;
  };

  // Kalau periode ini DEFAULT (project kosong) dan lagi aktif, sinkronkan ke
  // rate master Employee - PERSIS pola yang sudah ada di Database Karyawan.
  // Periode project-specific TIDAK PERNAH disentuh ke master (justru itu
  // intinya - biar bisa beda per project).
  const syncMasterIfDefaultActive = (f: PeriodeFormState, isActive: boolean) => {
    if (f.project || !isActive) return;
    if (isBulanan) {
      const patch = { basicSalary: parseInt(f.basicSalary) || 0, standbyRate: parseInt(f.standbyRate) || 0, overtimeRate: parseInt(f.overtimeRate) || 0, allowance: parseInt(f.allowance) || 0 };
      setEmployees((prev) => prev.map((e) => (e.id === employeeId ? { ...e, ...patch } : e)));
      setManpowerList((prev) => prev.map((m) => (m.id === employeeId ? { ...m, ...patch } : m)));
      api.put(`/api/employees/${employeeId}`, patch).catch((err) => console.error('Gagal sync gaji ke master:', err));
    } else {
      const patch = { dailyRate: parseInt(f.dailyRate) || 0, standbyRate: parseInt(f.standbyRate) || 0, overtimeRate: parseInt(f.overtimeRate) || 0, allowance: parseInt(f.allowance) || 0 };
      setEmployees((prev) => prev.map((e) => (e.id === employeeId ? { ...e, ...patch } : e)));
      setManpowerList((prev) => prev.map((m) => (m.id === employeeId ? { ...m, ...patch } : m)));
      api.put(`/api/employees/${employeeId}`, patch).catch((err) => console.error('Gagal sync rate ke master:', err));
    }
  };

  const handleAdd = () => {
    const err = validate(addForm);
    if (err) { alert(err); return; }
    const isActive = addForm.effectiveTo >= toTodayStr();
    const project = addForm.project || undefined;
    const position = project ? addForm.position.trim() : null;
    const changedAt = new Date().toISOString();

    if (isBulanan) {
      const newId = `SAL-${employeeId}-${Date.now()}`;
      const fields = { amount: parseInt(addForm.basicSalary) || 0, standbyRate: parseInt(addForm.standbyRate) || 0, overtimeRate: parseInt(addForm.overtimeRate) || 0, allowance: parseInt(addForm.allowance) || 0 };
      const entry: SalaryHistoryEntry = { id: newId, manpowerId: employeeId, ...fields, project, position, effectiveFrom: addForm.effectiveFrom, effectiveTo: addForm.effectiveTo, isActive, reason: project ? `Rate khusus proyek ${project}` : undefined, changedBy: role, changedAt };
      setSalaryHistory((prev) => [entry, ...prev]);
      api.post('/api/salary-history', { entryId: newId, employeeId, ...fields, project, position, effectiveFrom: addForm.effectiveFrom, effectiveTo: addForm.effectiveTo, isActive, reason: entry.reason, changedBy: role, changedAt })
        .catch((err2) => { console.error('Gagal simpan periode gaji:', err2); setSalaryHistory((prev) => prev.filter((s) => s.id !== newId)); alert(`GAGAL menyimpan ke database: ${err2.message}`); });
    } else {
      const newId = `RATE-${employeeId}-${Date.now()}`;
      const fields = { dailyRate: parseInt(addForm.dailyRate) || 0, standbyRate: parseInt(addForm.standbyRate) || 0, overtimeRate: parseInt(addForm.overtimeRate) || 0, allowance: parseInt(addForm.allowance) || 0 };
      const entry: RateHistoryEntry = { id: newId, manpowerId: employeeId, ...fields, project, position, effectiveFrom: addForm.effectiveFrom, effectiveTo: addForm.effectiveTo, isActive, changedBy: role, changedAt };
      setRateHistory((prev) => [entry, ...prev]);
      api.post('/api/rate-history', { entryId: newId, employeeId, ...fields, project, position, effectiveFrom: addForm.effectiveFrom, effectiveTo: addForm.effectiveTo, isActive, changedBy: role, changedAt })
        .catch((err2) => { console.error('Gagal simpan periode rate:', err2); setRateHistory((prev) => prev.filter((r) => r.id !== newId)); alert(`GAGAL menyimpan ke database: ${err2.message}`); });
    }
    syncMasterIfDefaultActive(addForm, isActive);
    setAddForm(emptyForm(fixedProject));
    setShowAdd(false);
  };

  const handleSaveEdit = (entryId: string) => {
    const err = validate(editForm, entryId);
    if (err) { alert(err); return; }
    const isActive = editForm.effectiveTo >= toTodayStr();
    const project = editForm.project || undefined;
    const position = project ? editForm.position.trim() : null;

    if (isBulanan) {
      const original = salaryHistory.find((s) => s.id === entryId);
      const fields = { amount: parseInt(editForm.basicSalary) || 0, standbyRate: parseInt(editForm.standbyRate) || 0, overtimeRate: parseInt(editForm.overtimeRate) || 0, allowance: parseInt(editForm.allowance) || 0 };
      const patch = { ...fields, project, position, effectiveFrom: editForm.effectiveFrom, effectiveTo: editForm.effectiveTo, isActive };
      setSalaryHistory((prev) => prev.map((s) => (s.id === entryId ? { ...s, ...patch } : s)));
      api.put(`/api/salary-history/${entryId}`, patch).catch((err2) => {
        console.error('Gagal update periode gaji:', err2);
        if (original) setSalaryHistory((prev) => prev.map((s) => (s.id === entryId ? original : s)));
        alert(`GAGAL menyimpan ke database: ${err2.message}\n\nPerubahan dibatalkan.`);
      });
    } else {
      const original = rateHistory.find((r) => r.id === entryId);
      const fields = { dailyRate: parseInt(editForm.dailyRate) || 0, standbyRate: parseInt(editForm.standbyRate) || 0, overtimeRate: parseInt(editForm.overtimeRate) || 0, allowance: parseInt(editForm.allowance) || 0 };
      const patch = { ...fields, project, position, effectiveFrom: editForm.effectiveFrom, effectiveTo: editForm.effectiveTo, isActive };
      setRateHistory((prev) => prev.map((r) => (r.id === entryId ? { ...r, ...patch } : r)));
      api.put(`/api/rate-history/${entryId}`, patch).catch((err2) => {
        console.error('Gagal update periode rate:', err2);
        if (original) setRateHistory((prev) => prev.map((r) => (r.id === entryId ? original : r)));
        alert(`GAGAL menyimpan ke database: ${err2.message}\n\nPerubahan dibatalkan.`);
      });
    }
    syncMasterIfDefaultActive(editForm, isActive);
    setEditingId(null);
  };

  const handleDelete = async (p: RateHistoryEntry | SalaryHistoryEntry) => {
    if (!(await askConfirm(`Apakah kamu yakin mau menghapus periode ${p.effectiveFrom} - ${p.effectiveTo || 'sekarang'} (${p.project || 'Default'}${p.position ? ` - ${p.position}` : ''})?\n\nIni beneran hapus baris riwayatnya, bukan cuma nonaktifin.`, { title: 'Hapus Periode Gaji', danger: true }))) return;
    if (isBulanan) {
      setSalaryHistory((prev) => prev.filter((s) => s.id !== p.id));
      api.delete(`/api/salary-history/${p.id}`).catch((err) => { console.error('Gagal hapus periode gaji:', err); setSalaryHistory((prev) => [p as SalaryHistoryEntry, ...prev]); alert(`GAGAL menghapus dari database: ${err.message}`); });
    } else {
      setRateHistory((prev) => prev.filter((r) => r.id !== p.id));
      api.delete(`/api/rate-history/${p.id}`).catch((err) => { console.error('Gagal hapus periode rate:', err); setRateHistory((prev) => [p as RateHistoryEntry, ...prev]); alert(`GAGAL menghapus dari database: ${err.message}`); });
    }
  };

  const fieldInput = (label: string, key: keyof PeriodeFormState, wide?: boolean) => (
    <div className={wide ? 'col-span-2' : ''}>
      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</label>
      <CurrencyInput value={form[key]} onChange={(v) => setForm((f) => ({ ...f, [key]: v }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
    </div>
  );

  // Posisi cuma relevan utk periode project (bukan Default). Pilihannya
  // NYAMBUNG ke "Daftar Role / Jabatan" yang dikelola di Modul Proyek ->
  // Kelola Role & Project (availableRoles) - nggak bisa diketik bebas, biar
  // nama posisinya selalu sama persis dengan daftar itu. Posisi lama yang
  // udah nggak ada di daftar tetap ditampilkan biar baris lama masih kebaca.
  const positionInput = (f: PeriodeFormState, setF: React.Dispatch<React.SetStateAction<PeriodeFormState>>) =>
    f.project ? (
      <div>
        <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Posisi <span className="text-rose-500">*</span></label>
        <select
          value={f.position}
          onChange={(e) => setF((x) => ({ ...x, position: e.target.value }))}
          className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
        >
          <option value="" disabled>Pilih posisi</option>
          {f.position && !availableRoles.includes(f.position) && <option value={f.position}>{f.position} (tidak ada di daftar Role)</option>}
          {availableRoles.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <span className="text-[9px] text-slate-400 block mt-0.5">Posisi belum ada? Tambah dulu di Modul Proyek &rarr; Kelola Role &amp; Project.</span>
      </div>
    ) : null;

  const rateFieldsForm = () => (
    <div className="grid grid-cols-2 gap-2">
      {isBulanan ? fieldInput('Gaji Pokok', 'basicSalary', true) : fieldInput('Gaji Harian', 'dailyRate')}
      {fieldInput('Standby', 'standbyRate')}
      {fieldInput('Overtime / 0.5 Jam', 'overtimeRate')}
      {fieldInput('Allowance', 'allowance')}
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{fixedProject ? 'Riwayat Gaji & Posisi' : 'Periode Rate'} ({emp.employeeType})</span>
        {!showAdd && !editingId && (
          <button onClick={() => {
            // Prefill posisi = jabatan karyawan saat ini (Basis Data Payroll),
            // kalau jabatan itu ada di daftar Role. Tetap bisa diganti.
            const currentRole = manpowerList.find((m) => m.id === employeeId)?.role || '';
            setAddForm({ ...emptyForm(fixedProject), position: availableRoles.includes(currentRole) ? currentRole : '' });
            setShowAdd(true);
          }} className="flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:text-blue-800">
            <Plus className="w-3 h-3" /> Tambah Periode
          </button>
        )}
      </div>

      {showAdd && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-2.5 mb-2 space-y-2">
          <div className={cn("grid gap-2", fixedProject ? "grid-cols-2" : "grid-cols-3")}>
            {!fixedProject && <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Project</label>
              <select value={addForm.project} onChange={(e) => setAddForm((f) => ({ ...f, project: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold">
                <option value="">Default</option>
                {knownProjects.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>}
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Dari</label>
              <input type="date" value={addForm.effectiveFrom} onChange={(e) => setAddForm((f) => ({ ...f, effectiveFrom: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold" />
            </div>
            <div>
              <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sampai</label>
              <input type="date" value={addForm.effectiveTo} onChange={(e) => setAddForm((f) => ({ ...f, effectiveTo: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold" />
            </div>
          </div>
          {positionInput(addForm, setAddForm)}
          {rateFieldsForm()}
          <div className="flex gap-1.5">
            <button onClick={handleAdd} className="flex-1 px-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold">Simpan Periode</button>
            <button onClick={() => setShowAdd(false)} className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[10px] font-bold">Batal</button>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <p className="text-[11px] text-slate-400">{fixedProject ? 'Belum ada gaji & posisi tercatat di project ini.' : 'Belum ada periode rate tercatat.'}</p>
      ) : (
        <div className="space-y-1.5">
          {list.map((p) => {
            const isEditing = editingId === p.id;
            if (isEditing) {
              return (
                <div key={p.id} className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
                  <div className={cn("grid gap-2", fixedProject ? "grid-cols-2" : "grid-cols-3")}>
                    {!fixedProject && <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Project</label>
                      <select value={editForm.project} onChange={(e) => setEditForm((f) => ({ ...f, project: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold">
                        <option value="">Default</option>
                        {knownProjects.map((pr) => <option key={pr} value={pr}>{pr}</option>)}
                      </select>
                    </div>}
                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Dari</label>
                      <input type="date" value={editForm.effectiveFrom} onChange={(e) => setEditForm((f) => ({ ...f, effectiveFrom: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold" />
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sampai</label>
                      <input type="date" value={editForm.effectiveTo} onChange={(e) => setEditForm((f) => ({ ...f, effectiveTo: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] font-semibold" />
                    </div>
                  </div>
                  {positionInput(editForm, setEditForm)}
                  {rateFieldsForm()}
                  <div className="flex gap-1.5">
                    <button onClick={() => handleSaveEdit(p.id)} className="flex items-center gap-1 px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold"><Check className="w-3 h-3" /> Simpan</button>
                    <button onClick={() => setEditingId(null)} className="flex items-center gap-1 px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[10px] font-bold"><X className="w-3 h-3" /> Batal</button>
                  </div>
                </div>
              );
            }
            return (
              <div key={p.id} className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-800">
                      {isBulanan ? `Rp ${(p as SalaryHistoryEntry).amount.toLocaleString('id-ID')}/bln` : `Rp ${(p as RateHistoryEntry).dailyRate.toLocaleString('id-ID')}/hari`}
                    </span>
                    {!fixedProject && (
                      <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-bold", p.project ? "bg-blue-100 text-blue-700" : "bg-slate-200 text-slate-500")}>
                        {p.project || 'Default'}
                      </span>
                    )}
                    {p.position && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-indigo-100 text-indigo-700">{p.position}</span>
                    )}
                    <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-bold uppercase", p.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600")}>
                      {p.isActive ? 'Aktif' : 'Selesai'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono block mt-0.5">{p.effectiveFrom} &rarr; {p.effectiveTo || 'sekarang'}</span>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => startEdit(p)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Edit periode ini"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => handleDelete(p)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Hapus periode ini"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}