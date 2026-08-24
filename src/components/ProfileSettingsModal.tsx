import React, { useState } from 'react';
import { X, User, Mail, IdCard, ShieldCheck, KeyRound, Save } from 'lucide-react';
import { cn } from '../lib/utils';

// ============================================================================
// Pengaturan Profil - dibuka dari kartu user di sidebar.
// Isinya: lihat/ubah data diri, lihat email & role (read-only), ganti password.
//
// Email login & Role SENGAJA nggak bisa diubah sendiri sama user:
//  - Email dipakai buat login & reset password, gantinya harus lewat admin
//    supaya nggak ada yang kekunci di luar akunnya sendiri.
//  - Role nentuin hak akses, jadi cuma admin yang boleh ngatur.
// ============================================================================

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  employeeId: string | null;
  role: string;
}

interface Props {
  user: AuthUser;
  onClose: () => void;
  onUpdated: (u: AuthUser) => void;
}

const roleLabel = (r: string) => r;

const getToken = () => window.localStorage.getItem('token') || window.sessionStorage.getItem('token');

const simpanUserKeStorage = (u: AuthUser) => {
  const store = window.localStorage.getItem('token') ? window.localStorage : window.sessionStorage;
  store.setItem('authUser', JSON.stringify(u));
};

export function ProfileSettingsModal({ user, onClose, onUpdated }: Props) {
  const [tab, setTab] = useState<'profil' | 'sandi'>('profil');

  const [nama, setNama] = useState(user.name || '');
  const [empId, setEmpId] = useState(user.employeeId || '');

  const [pwLama, setPwLama] = useState('');
  const [pwBaru, setPwBaru] = useState('');
  const [pwKonfirmasi, setPwKonfirmasi] = useState('');

  const [pesan, setPesan] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  const kirim = async (url: string, method: string, body: any) => {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  };

  const simpanProfil = async () => {
    if (!nama.trim()) { setPesan({ text: 'Nama tidak boleh kosong.', ok: false }); return; }
    setLoading(true); setPesan(null);
    try {
      const { ok, data } = await kirim('/api/auth/profile', 'PUT', { name: nama, employeeId: empId });
      if (!ok) { setPesan({ text: data?.error || 'Gagal menyimpan.', ok: false }); return; }
      simpanUserKeStorage(data.user);
      onUpdated(data.user);
      setPesan({ text: data.message || 'Profil berhasil diperbarui.', ok: true });
    } catch {
      setPesan({ text: 'Tidak bisa menghubungi server.', ok: false });
    } finally { setLoading(false); }
  };

  const gantiSandi = async () => {
    if (!pwLama || !pwBaru) { setPesan({ text: 'Kata sandi lama & baru wajib diisi.', ok: false }); return; }
    if (pwBaru.length < 6) { setPesan({ text: 'Kata sandi baru minimal 6 karakter.', ok: false }); return; }
    if (pwBaru !== pwKonfirmasi) { setPesan({ text: 'Konfirmasi kata sandi tidak cocok.', ok: false }); return; }
    setLoading(true); setPesan(null);
    try {
      const { ok, data } = await kirim('/api/auth/change-password', 'POST', { passwordLama: pwLama, passwordBaru: pwBaru });
      if (!ok) { setPesan({ text: data?.error || 'Gagal mengubah kata sandi.', ok: false }); return; }
      setPwLama(''); setPwBaru(''); setPwKonfirmasi('');
      setPesan({ text: data.message || 'Kata sandi berhasil diubah.', ok: true });
    } catch {
      setPesan({ text: 'Tidak bisa menghubungi server.', ok: false });
    } finally { setLoading(false); }
  };

  const inputClass = "w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none";
  const labelClass = "text-[10px] font-bold text-slate-500 uppercase tracking-wider";
  const readonlyClass = "w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 cursor-not-allowed";

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-90 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
          <div>
            <h2 className="font-bold text-base text-slate-800">Pengaturan Akun</h2>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">
              {user.email}
            </span>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-6 pt-4">
          <button
            onClick={() => { setTab('profil'); setPesan(null); }}
            className={cn("px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
              tab === 'profil' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600")}
          >
            Data Diri
          </button>
          <button
            onClick={() => { setTab('sandi'); setPesan(null); }}
            className={cn("px-3 py-1.5 text-[11px] font-bold rounded-t-lg border-b-2 transition-colors",
              tab === 'sandi' ? "border-blue-600 text-blue-600" : "border-transparent text-slate-400 hover:text-slate-600")}
          >
            Ganti Kata Sandi
          </button>
        </div>
        <div className="border-b border-slate-100 mx-6" />

        <div className="p-6 space-y-4">
          {pesan && (
            <div className={cn("px-3 py-2 rounded-lg text-xs font-bold border",
              pesan.ok ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700")}>
              {pesan.text}
            </div>
          )}

          {tab === 'profil' ? (
            <>
              <div>
                <label className={labelClass}><User className="w-3 h-3 inline mr-1" />Nama Lengkap</label>
                <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} />
              </div>

              <div>
                <label className={labelClass}><IdCard className="w-3 h-3 inline mr-1" />ID Karyawan</label>
                <input type="text" value={empId} onChange={(e) => setEmpId(e.target.value)} placeholder="cth. EMP-00214" className={cn(inputClass, "mt-1")} disabled={loading} />
                <span className="text-[9px] text-slate-400 mt-1 block">Bisa dipakai buat login selain email.</span>
              </div>

              <div>
                <label className={labelClass}><Mail className="w-3 h-3 inline mr-1" />Email Login</label>
                <input type="text" value={user.email} readOnly className={cn(readonlyClass, "mt-1")} />
                <span className="text-[9px] text-slate-400 mt-1 block">Untuk mengganti email, hubungi administrator.</span>
              </div>

              <div>
                <label className={labelClass}><ShieldCheck className="w-3 h-3 inline mr-1" />Role / Hak Akses</label>
                <input type="text" value={roleLabel(user.role)} readOnly className={cn(readonlyClass, "mt-1")} />
                <span className="text-[9px] text-slate-400 mt-1 block">Hanya administrator yang dapat mengubah hak akses.</span>
              </div>

              <button
                onClick={simpanProfil}
                disabled={loading}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors"
              >
                <Save className="w-3.5 h-3.5" /> {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </>
          ) : (
            <>
              <div>
                <label className={labelClass}>Kata Sandi Lama</label>
                <input type="password" value={pwLama} onChange={(e) => setPwLama(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="current-password" />
              </div>
              <div>
                <label className={labelClass}>Kata Sandi Baru <span className="text-slate-400 font-normal">(min. 6 karakter)</span></label>
                <input type="password" value={pwBaru} onChange={(e) => setPwBaru(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="new-password" />
              </div>
              <div>
                <label className={labelClass}>Konfirmasi Kata Sandi Baru</label>
                <input type="password" value={pwKonfirmasi} onChange={(e) => setPwKonfirmasi(e.target.value)} className={cn(inputClass, "mt-1")} disabled={loading} autoComplete="new-password" />
              </div>

              <button
                onClick={gantiSandi}
                disabled={loading}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" /> {loading ? 'Memproses...' : 'Ubah Kata Sandi'}
              </button>

              <span className="text-[9px] text-slate-400 block text-center leading-relaxed">
                Lupa kata sandi lama? Keluar dari sistem, lalu gunakan "Lupa kata sandi?" di halaman masuk untuk mengaturnya lewat email.
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}