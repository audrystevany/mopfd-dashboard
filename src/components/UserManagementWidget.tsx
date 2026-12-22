import React, { useEffect, useState } from 'react';
import { UserCheck, UserX, Trash2, KeyRound, ShieldCheck, Clock, MailCheck, FolderKanban, Unlock, X, SmartphoneNfc } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Role } from '../types';
import { useConfirm } from '../context/ConfirmContext';
import { useAppContext } from '../store';
import { TWO_FACTOR_ENABLED } from '../lib/features';

// ============================================================================
// Manajemen Pengguna - tempat admin menyetujui akun hasil pendaftaran mandiri
// (signup), mengatur role, menonaktifkan, atau menghapus akun.
//
// Akun hasil signup masuk dengan status NONAKTIF dan role terendah. Selama
// belum disetujui di sini, user itu nggak bisa masuk ke sistem sama sekali.
// ============================================================================

const ROLE_OPTIONS: Role[] = [
  'Super Admin',
  'Admin',
  'HR & Payroll Mgr',
  'Project Manager',
  'Manpower / Staff',
];

// Label tampilan - nilai internalnya tetap 'Super Admin'
const roleLabel = (r: string) => r;

interface AppUser {
  id: string;
  email: string;
  name: string | null;
  employeeId: string | null;
  role: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  lockedUntil?: string | null;
  totpEnabled?: boolean;
  createdAt: string;
  projects?: string[];
}

// Peran yang wajib verifikasi 2 langkah (sama dengan lib/mfa.ts di backend).
const ROLE_WAJIB_2FA = ['Super Admin', 'Admin', 'HR & Payroll Mgr'];

const formatTanggal = (iso: string | null) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

export function UserManagementWidget({ role }: { role: Role }) {
  const askConfirm = useConfirm();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [notif, setNotif] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);
  const { availableProjects } = useAppContext();
  // Pengguna yang sedang diatur daftar proyeknya (khusus Project Manager).
  const [aturProyek, setAturProyek] = useState<{ user: AppUser; pilihan: string[] } | null>(null);

  const flash = (text: string, type: 'ok' | 'err' = 'ok') => {
    setNotif({ text, type });
    setTimeout(() => setNotif(null), 3500);
  };

  const muatUlang = () => {
    api.get<AppUser[]>('/api/users')
      .then(setUsers)
      .catch((err) => {
        console.error('Gagal ambil daftar pengguna:', err);
        flash('Gagal memuat daftar pengguna.', 'err');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { muatUlang(); }, []);

  const patchUser = (id: string, patch: Partial<AppUser>, pesanSukses: string) => {
    const sebelum = users.find((u) => u.id === id);
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
    api.put(`/api/users/${id}`, patch)
      .then(() => flash(pesanSukses))
      .catch((err) => {
        console.error('Gagal update pengguna:', err);
        if (sebelum) setUsers((prev) => prev.map((u) => (u.id === id ? sebelum : u)));
        flash(`Gagal menyimpan: ${err.message}`, 'err');
      });
  };

  const handleSetujui = (u: AppUser) => patchUser(u.id, { isActive: true }, `Akun ${u.name || u.email} disetujui.`);
  const handleNonaktifkan = async (u: AppUser) => {
    if (!(await askConfirm(`Nonaktifkan akun ${u.name || u.email}?\n\nAkun ini nggak akan bisa masuk lagi sampai diaktifkan ulang.`, { title: 'Nonaktifkan Akun', confirmText: 'Ya, Nonaktifkan', danger: true }))) return;
    patchUser(u.id, { isActive: false }, `Akun ${u.name || u.email} dinonaktifkan.`);
  };
  const handleVerifikasiManual = async (u: AppUser) => {
    if (!(await askConfirm(
      `Tandai email ${u.email} sebagai terverifikasi secara manual?\n\nPakai ini kalau email verifikasi nggak sampai ke pendaftar (masalah SMTP/spam) TAPI kamu yakin emailnya benar & orangnya memang berhak.`,
      { title: 'Verifikasi Email Manual', confirmText: 'Ya, Verifikasi' }
    ))) return;
    patchUser(u.id, { emailVerified: true }, `Email ${u.email} ditandai terverifikasi.`);
  };

  const handleGantiRole = (u: AppUser, roleBaru: string) =>
    patchUser(u.id, { role: roleBaru }, `Role ${u.name || u.email} diubah jadi ${roleLabel(roleBaru)}.`);

  const handleResetPw = (u: AppUser) => {
    const pw = window.prompt(`Atur kata sandi baru untuk ${u.name || u.email} (minimal 8 karakter):`);
    if (!pw) return;
    if (pw.length < 8) { flash('Kata sandi minimal 8 karakter.', 'err'); return; }
    api.post(`/api/users/${u.id}/reset-password`, { password: pw })
      .then(() => flash(`Kata sandi ${u.name || u.email} berhasil diatur ulang.`))
      .catch((err) => flash(`Gagal reset: ${err.message}`, 'err'));
  };

  // Project Manager hanya bisa melihat data proyek yang dicentang di sini
  // (disaring di backend).
  const simpanProyek = () => {
    if (!aturProyek) return;
    const { user, pilihan } = aturProyek;
    api.put<{ projects: string[] }>(`/api/users/${user.id}/projects`, { projects: pilihan })
      .then((r) => {
        setUsers((prev) => prev.map((x) => (x.id === user.id ? { ...x, projects: r.projects } : x)));
        flash(`Proyek ${user.name || user.email} disimpan (${r.projects.length}).`);
        setAturProyek(null);
      })
      .catch((err) => flash(`Gagal menyimpan proyek: ${err.message}`, 'err'));
  };

  const handleBukaKunci = (u: AppUser) => {
    api.put(`/api/users/${u.id}`, { unlock: true })
      .then(() => {
        setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, lockedUntil: null } : x)));
        flash(`Kunci akun ${u.name || u.email} dibuka.`);
      })
      .catch((err) => flash(`Gagal membuka kunci: ${err.message}`, 'err'));
  };

  const handleReset2fa = async (u: AppUser) => {
    if (!(await askConfirm(
      `Reset verifikasi 2 langkah untuk ${u.name || u.email}?

Pakai ini kalau HP-nya hilang DAN kode cadangannya juga hilang. Pastikan dulu orangnya benar (konfirmasi langsung / telepon).

Semua sesi akun ini akan dikeluarkan.` +
      (ROLE_WAJIB_2FA.includes(u.role) ? ' Karena perannya wajib 2FA, dia akan diminta memasang ulang saat masuk berikutnya.' : ''),
      { title: 'Reset 2FA', confirmText: 'Ya, Reset', danger: true }
    ))) return;
    api.post(`/api/users/${u.id}/reset-mfa`, {})
      .then(() => {
        setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, totpEnabled: false } : x)));
        flash(`2FA ${u.name || u.email} direset.`);
      })
      .catch((err) => flash(`Gagal reset 2FA: ${err.message}`, 'err'));
  };

  const handleHapus = async (u: AppUser) => {
    if (!(await askConfirm(`Hapus akun ${u.name || u.email} secara permanen?\n\nTindakan ini tidak bisa dibatalkan.`, { title: 'Hapus Akun', danger: true }))) return;
    const sebelum = users;
    setUsers((prev) => prev.filter((x) => x.id !== u.id));
    api.delete(`/api/users/${u.id}`)
      .then(() => flash(`Akun ${u.name || u.email} dihapus.`))
      .catch((err) => {
        if (err?.message?.includes('(404)')) return;
        setUsers(sebelum);
        flash(`Gagal menghapus: ${err.message}`, 'err');
      });
  };

  const menunggu = users.filter((u) => !u.isActive);
  const aktif = users.filter((u) => u.isActive);

  const renderBaris = (u: AppUser, pending: boolean) => (
    <tr key={u.id} className="hover:bg-slate-50/50 transition-colors">
      <td className="py-3 px-4">
        <span className="font-bold text-slate-800 block">{u.name || '-'}</span>
        <span className="text-[10px] text-slate-400 font-mono block">{u.email}</span>
        <span className={cn(
          "inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase",
          u.emailVerified ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
        )}>
          {u.emailVerified ? 'Email terverifikasi' : 'Email belum diverifikasi'}
        </span>
        {TWO_FACTOR_ENABLED && (
        <span className={cn(
          "inline-block mt-1 ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase",
          u.totpEnabled ? "bg-emerald-100 text-emerald-700"
            : ROLE_WAJIB_2FA.includes(u.role) ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"
        )} title={!u.totpEnabled && ROLE_WAJIB_2FA.includes(u.role) ? 'Akan diminta memasang Google Authenticator saat masuk berikutnya' : undefined}>
          {u.totpEnabled ? '2FA aktif' : ROLE_WAJIB_2FA.includes(u.role) ? '2FA wajib, belum dipasang' : '2FA tidak aktif'}
        </span>
        )}
      </td>
      <td className="py-3 px-4 font-mono text-slate-600">{u.employeeId || '-'}</td>
      <td className="py-3 px-4">
        <select
          value={u.role}
          onChange={(e) => handleGantiRole(u, e.target.value)}
          className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
        >
          {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
        </select>
        {u.role === 'Project Manager' && (
          <button
            onClick={() => setAturProyek({ user: u, pilihan: [...(u.projects || [])] })}
            className={cn(
              "mt-1 flex items-center gap-1 text-[10px] font-bold",
              (u.projects || []).length ? "text-blue-600 hover:text-blue-800" : "text-amber-600 hover:text-amber-800"
            )}
            title="Atur proyek yang jadi tanggung jawab akun ini"
          >
            <FolderKanban className="w-3 h-3" />
            {(u.projects || []).length ? `${u.projects!.length} proyek` : 'Belum ada proyek'}
          </button>
        )}
        {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
          <span className="mt-1 block text-[9px] font-bold text-rose-600 uppercase">Terkunci (salah sandi)</span>
        )}
      </td>
      <td className="py-3 px-4 font-mono text-slate-500">{formatTanggal(u.createdAt)}</td>
      <td className="py-3 px-4 font-mono text-slate-500">{formatTanggal(u.lastLoginAt)}</td>
      <td className="py-3 px-4">
        <div className="flex items-center justify-center gap-1">
          {!u.emailVerified && (
            <button
              onClick={() => handleVerifikasiManual(u)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[10px] font-bold rounded-lg transition-colors"
              title="Tandai email terverifikasi secara manual"
            >
              <MailCheck className="w-3 h-3" /> Verifikasi Manual
            </button>
          )}
          {pending ? (
            <button
              onClick={() => handleSetujui(u)}
              disabled={!u.emailVerified}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-lg transition-colors",
                u.emailVerified
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              )}
              title={u.emailVerified ? "Setujui & aktifkan akun" : "Email belum diverifikasi - belum bisa disetujui"}
            >
              <UserCheck className="w-3 h-3" /> Setujui
            </button>
          ) : (
            <button
              onClick={() => handleNonaktifkan(u)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 hover:bg-amber-50 border border-slate-200 text-slate-600 hover:text-amber-700 text-[10px] font-bold rounded-lg transition-colors"
              title="Nonaktifkan akun"
            >
              <UserX className="w-3 h-3" /> Nonaktifkan
            </button>
          )}
          {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
            <button
              onClick={() => handleBukaKunci(u)}
              className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-600 rounded transition-colors border border-amber-200"
              title="Buka kunci akun (terkunci karena salah kata sandi berulang)"
            >
              <Unlock className="w-3.5 h-3.5" />
            </button>
          )}
          {TWO_FACTOR_ENABLED && u.totpEnabled && (
            <button
              onClick={() => handleReset2fa(u)}
              className="p-1.5 bg-slate-50 hover:bg-amber-50 text-slate-500 hover:text-amber-600 rounded transition-colors border border-slate-200"
              title="Reset verifikasi 2 langkah (HP & kode cadangan hilang)"
            >
              <SmartphoneNfc className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => handleResetPw(u)}
            className="p-1.5 bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors border border-slate-200"
            title="Atur ulang kata sandi"
          >
            <KeyRound className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => handleHapus(u)}
            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-500 hover:text-rose-700 rounded transition-colors"
            title="Hapus akun"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );

  const HEADER = (
    <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
      <th className="py-3 px-4">Nama & Email</th>
      <th className="py-3 px-4">ID Karyawan</th>
      <th className="py-3 px-4">Role / Hak Akses</th>
      <th className="py-3 px-4">Terdaftar</th>
      <th className="py-3 px-4">Login Terakhir</th>
      <th className="py-3 px-4 text-center">Aksi</th>
    </tr>
  );

  return (
    <div className="space-y-6">
      {notif && (
        <div className={cn(
          "px-3 py-2 rounded-lg text-xs font-bold border",
          notif.type === 'ok' ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"
        )}>
          {notif.text}
        </div>
      )}

      {/* ---------- MENUNGGU PERSETUJUAN ---------- */}
      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Menunggu Persetujuan
            </CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              Akun hasil pendaftaran mandiri - belum bisa masuk sampai disetujui
            </span>
          </div>
          {menunggu.length > 0 && (
            <span className="text-[10px] font-bold bg-amber-50 text-amber-700 px-2.5 py-1 rounded-full border border-amber-100 shrink-0">
              {menunggu.length} menunggu
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Memuat...</div>
        ) : menunggu.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl">
            <ShieldCheck className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-400">Tidak ada pendaftaran yang menunggu persetujuan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-amber-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>{HEADER}</thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {menunggu.map((u) => renderBaris(u, true))}
              </tbody>
            </table>
            <span className="text-[9px] text-amber-700 font-medium block px-4 py-2 bg-amber-50/60">
              Tentukan Role-nya dulu sebelum klik "Setujui". Tombol Setujui baru aktif setelah pendaftar memverifikasi emailnya lewat link yang dikirim saat mendaftar.
            </span>
          </div>
        )}
      </Card>

      {/* ---------- AKUN AKTIF ---------- */}
      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <CardTitle className="mb-0">Akun Aktif</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              {aktif.length} pengguna bisa masuk ke sistem
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Memuat...</div>
        ) : aktif.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl">
            <p className="text-xs text-slate-400">Belum ada akun aktif.</p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>{HEADER}</thead>
              <tbody className="text-xs font-medium divide-y divide-slate-100">
                {aktif.map((u) => renderBaris(u, false))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {/* ---------- MODAL ATUR PROYEK (Project Manager) ---------- */}
      {aturProyek && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-90 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-start gap-4 p-5 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-sm text-slate-800">Proyek yang Dipegang</h3>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {aturProyek.user.name || aturProyek.user.email} hanya bisa melihat data karyawan, absensi, SP & sanksi di proyek yang dicentang.
                </span>
              </div>
              <button onClick={() => setAturProyek(null)} className="p-1.5 hover:bg-slate-100 text-slate-400 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-1.5">
              {[...new Set([...availableProjects, ...aturProyek.pilihan])].sort().map((proj) => {
                const dipilih = aturProyek.pilihan.includes(proj);
                return (
                  <label key={proj} className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer px-2 py-1.5 rounded hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={dipilih}
                      onChange={() =>
                        setAturProyek((prev) => prev && {
                          ...prev,
                          pilihan: dipilih ? prev.pilihan.filter((x) => x !== proj) : [...prev.pilihan, proj],
                        })
                      }
                    />
                    {proj}
                  </label>
                );
              })}
              {availableProjects.length === 0 && aturProyek.pilihan.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-4">Belum ada daftar proyek. Tambahkan dulu di Kelola Role & Project.</p>
              )}
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
              <button onClick={() => setAturProyek(null)} className="px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-lg">Batal</button>
              <button onClick={simpanProyek} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg">
                Simpan ({aturProyek.pilihan.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}