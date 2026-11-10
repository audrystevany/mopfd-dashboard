import { cn } from './utils';
import { Employee, Sanction, WarningLetter } from '../types';

// ============================================================================
// Helper bersama Sanksi & Surat Peringatan - dipakai di halaman Sanksi,
// Database Karyawan (kolom Status), dan Detail Karyawan, biar urutan
// keparahan & warnanya sama di mana-mana.
// ============================================================================

export const ADMIN_SANCTION_OPTIONS = ['Teguran Lisan', 'Teguran Tertulis', 'SP1', 'SP2', 'SP3', 'PHK', 'Blacklist'];
export const CATEGORY_OPTIONS = ['General Work', 'WAH', 'Criminal'];
export const DIVISION_OPTIONS = ['EPC', 'Service'];

// Samakan penulisan: "SP 1" (Surat Peringatan) & "SP1" (Sanksi) dianggap
// tingkat yang sama.
export const normalizeLevel = (s: string): string => {
  const k = (s || '').replace(/\s+/g, '').toLowerCase();
  if (k === 'sp1') return 'SP1';
  if (k === 'sp2') return 'SP2';
  if (k === 'sp3') return 'SP3';
  if (k === 'phk') return 'PHK';
  if (k === 'blacklist') return 'Blacklist';
  if (k.startsWith('teguranlisan')) return 'Teguran Lisan';
  if (k.startsWith('teguran')) return 'Teguran Tertulis';
  return s;
};

const SEVERITY: Record<string, number> = {
  'Teguran Lisan': 1, 'Teguran Tertulis': 2, SP1: 3, SP2: 4, SP3: 5, PHK: 6, Blacklist: 7,
};
export const severityOf = (s: string) => SEVERITY[normalizeLevel(s)] ?? 0;

export const levelBadgeClass = (s: string) => {
  const lv = normalizeLevel(s);
  return cn(
    'text-[10px] px-2 py-0.5 rounded font-bold uppercase border whitespace-nowrap',
    lv === 'Teguran Lisan' && 'bg-yellow-50 text-yellow-700 border-yellow-200',
    lv === 'Teguran Tertulis' && 'bg-yellow-100 text-yellow-800 border-yellow-200',
    lv === 'SP1' && 'bg-amber-100 text-amber-700 border-amber-200',
    lv === 'SP2' && 'bg-orange-100 text-orange-700 border-orange-200',
    lv === 'SP3' && 'bg-rose-100 text-rose-700 border-rose-200',
    lv === 'PHK' && 'bg-red-700 text-white border-red-700',
    lv === 'Blacklist' && 'bg-slate-900 text-white border-slate-900',
    !SEVERITY[lv] && 'bg-slate-100 text-slate-600 border-slate-200'
  );
};

// Warna 1 baris penuh di tabel Database Karyawan.
export const levelRowClass = (s?: string) => {
  if (!s) return '';
  const lv = normalizeLevel(s);
  return cn(
    (lv === 'Teguran Lisan' || lv === 'Teguran Tertulis') && 'bg-yellow-50',
    lv === 'SP1' && 'bg-amber-50',
    lv === 'SP2' && 'bg-orange-50',
    lv === 'SP3' && 'bg-rose-50',
    lv === 'PHK' && 'bg-red-100',
    lv === 'Blacklist' && 'bg-slate-200'
  );
};

const normNik = (s?: string | null) => (s || '').replace(/\D/g, '');

// Sanksi ini punya karyawan ini? Cocokkan lewat ID, cadangannya NIK (buat
// sanksi yang diinput manual / orangnya baru didaftarkan belakangan).
export const sanctionMatchesEmployee = (s: Sanction, emp: Pick<Employee, 'id' | 'nik'>) =>
  (!!s.manpowerId && s.manpowerId === emp.id) || (!!normNik(s.nik) && normNik(s.nik) === normNik(emp.nik));

export const sortSanctions = (list: Sanction[]) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));

// Status disiplin AKTIF tertinggi gabungan SP + Sanksi buat satu karyawan.
export function getDisciplineSummary(
  emp: Employee,
  warningLetters: WarningLetter[],
  sanctions: Sanction[],
  matchesLetter: (l: WarningLetter, emp: Employee) => boolean
) {
  const activeLetters = warningLetters.filter((l) => l.status === 'Aktif' && matchesLetter(l, emp));
  const activeSanctions = sortSanctions(sanctions.filter((s) => s.status === 'Aktif' && sanctionMatchesEmployee(s, emp)));
  const levels = [...activeLetters.map((l) => l.type as string), ...activeSanctions.map((s) => s.adminSanction)];
  const top = levels.sort((a, b) => severityOf(b) - severityOf(a))[0] || null;
  return { top, activeLetters, activeSanctions };
}

// Format tanggal kayak di Excel: 8-Jun-2024
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const formatSanctionDate = (iso: string) => {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d}-${MONTHS[m - 1]}-${y}`;
};

export const formatRp = (v?: number | null) => (v ? `Rp${Math.round(v).toLocaleString('id-ID')}` : '-');

// Kompres foto di browser sebelum diupload: sisi terpanjang maks 1280px,
// JPEG kualitas 0.75 - foto HP 4-5 MB biasanya jadi ~150-300 KB.
export function compressImage(file: File, maxSide = 1280, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Browser tidak mendukung kompres gambar')); return; }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
