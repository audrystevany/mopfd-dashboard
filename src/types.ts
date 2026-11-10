export type Role = 'Super Admin' | 'Admin' | 'HR & Payroll Mgr' | 'Project Manager' | 'Manpower / Staff';

export interface AbsensiData {
  status: string;
  count: number;
}

export interface KpiData {
  id: string;
  name: string;
  score: number;
  trend: 'up' | 'down' | 'flat';
}

export interface SalaryData {
  month: string;
  budget: number;
  actual: number;
}

export interface InsuranceData {
  manpowerId: string;
  manpowerName: string;
  bpjsKetenagakerjaan: 'Aktif' | 'Masa Tenggang' | 'Tidak Aktif';
  bpjsKesehatan: 'Aktif' | 'Masa Tenggang' | 'Tidak Aktif';
  // Tanggal karyawan ini TERAKHIR DIDAFTARKAN/diperpanjang BPJS-nya.
  // Diisi manual - BPJS diperpanjang tiap bulan, dan pencatatannya dilakukan
  // sendiri oleh admin, bukan otomatis dari sistem.
  lastChecked: string;
}

export interface InvoiceData {
  id: string;
  tanggal: string;       // YYYY-MM-DD
  kodeProject: string;
  rekTujuan: string;
  fixCost: number;
  varCost: number;
  remark: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Revision' | 'Done';
  // Terintegrasi dari perhitungan payroll karyawan Harian (Gaji Harian +
  // Standby + Overtime + Allowance, dijumlah semua karyawan). Nilai ini
  // di-SNAPSHOT begitu invoice dibuat/difinalisasi - nggak ikut berubah lagi
  // walau attendance/rate master diedit belakangan.
  subtotalPayroll?: number;
  managementFee?: number;      // 5% dari subtotalPayroll
  grandTotalInvoice?: number;  // subtotalPayroll + managementFee
  budget?: number;              // budget dari kantor buat proyek/periode ini
  realisasi?: number;           // = grandTotalInvoice
  selisihBudget?: number;       // budget - realisasi (negatif = over budget)
}

export interface RecruitmentData {
  role: string;
  target: number;
  fulfilled: number;
}

export interface Manpower {
  id: string;
  name: string;
  role: string;
  project: string;
  employeeType?: 'Harian' | 'Bulanan'; // jenis karyawan: harian (part-time) atau bulanan
  status: 'Hadir' | 'Standby' | 'Cuti' | 'Dinas Luar' | 'Sakit/Izin' | 'Tidak Hadir';
  shift?: 'Pagi' | 'Siang' | 'Pagi & Siang'; // hanya relevan untuk karyawan harian pada data absensi
  overtimeHours: number;
  allowanceGiven?: boolean; // Allowance diberikan di hari/absensi ini - khusus karyawan Harian
  // Khusus record absensi: siapa (nama user login) & kapan terakhir diubah.
  updatedBy?: string;
  updatedAt?: string;
  // Rate di bawah ini hanya dipakai buat TAMPILAN/referensi cepat (mis. di
  // Basis Data Payroll) - sumber kebenaran (master) ada di Employee.dailyRate
  // dkk, diedit dari Database Karyawan.
  dailyRate?: number;   // rate harian, khusus karyawan Harian (Rp/hari kehadiran)
  standbyRate?: number; // rate standby harian, khusus karyawan Harian (Rp/hari standby)
  basicSalary?: number;
  allowance?: number;   // tunjangan (Rp/bulan)
  overtimeRate?: number;
}

export interface Employee {
  id: string;
  nik: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address?: string;              // alamat domisili
  emergencyContactPhone?: string; // nomor kontak darurat (beda dari nomor HP karyawan sendiri)
  role?: string;
  project?: string;
  employeeType?: 'Harian' | 'Bulanan'; // nentuin sistem gaji yang dipakai
  basicSalary?: number;   // gaji bulanan, khusus tipe Bulanan
  // Master rate payroll KHUSUS karyawan Harian - satu-satunya sumber rate,
  // diisi/diedit dari sini aja (Detail Karyawan), dipakai buat SEMUA
  // perhitungan payroll. Nggak bisa diedit lagi dari Atur Gaji atau Project.
  dailyRate?: number;     // Gaji Harian (Full Day / Pagi & Siang)
  standbyRate?: number;   // Rate Standby - nominal sendiri, TERPISAH dari Gaji Harian
  overtimeRate?: number;  // Rate Overtime PER 0.5 JAM
  allowance?: number;     // Allowance - ditambahkan kalau "diberikan" di attendance/payroll
}

export interface FitToWorkEntry {
  id: string;
  manpowerId: string;
  date: string;
  items: Record<string, boolean>; // key kriteria -> true kalau dicentang (artinya kriteria ini ADA/bermasalah)
  notes: string;
  checkedBy: string;
  isFit: boolean; // true hanya kalau TIDAK ADA satupun kriteria yang dicentang
}

export interface RoleHistoryEntry {
  id: string;
  manpowerId: string;
  role: string;
  dateStart: string;       // tanggal mulai menjabat role ini
  dateEnd: string | null;  // tanggal berakhir menjabat role ini (null = masih aktif)
  isActive: boolean;
}

export interface ProjectPlacementEntry {
  id: string;
  manpowerId: string;
  project: string;
  dateStart: string;        // tanggal mulai ditempatkan di proyek ini
  dateEnd: string | null;   // tanggal terakhir kerja di proyek ini (null = masih aktif)
  isActive: boolean;
}

export interface SalaryHistoryEntry {
  id: string;
  manpowerId: string;
  amount: number;
  standbyRate?: number;
  overtimeRate?: number;
  allowance?: number;
  // null/undefined = rate DEFAULT employee ini. Terisi = rate ini KHUSUS
  // berlaku utk employee+project ini (lihat lib/rateResolver.ts).
  project?: string | null;
  // Posisi/jabatan di project ini selama periode ini. Satu orang boleh punya
  // >1 posisi di project yang sama (masing-masing gaji sendiri).
  position?: string | null;
  effectiveFrom: string;       // YYYY-MM-DD
  effectiveTo: string | null;  // YYYY-MM-DD, null kalau masih aktif
  isActive: boolean;
  reason?: string;
  changedBy: string;           // role/user yang melakukan perubahan
  changedAt: string;           // ISO datetime - waktu perubahan tercatat
}

// Histori rate KHUSUS karyawan Harian - Gaji Harian/Standby/Overtime/Allowance
// dijadiin SATU bundel per periode (bukan per field), soalnya biasanya berubah
// bareng-bareng. Tiap kali rate diedit di Database Karyawan, entri lama
// ditutup (effectiveTo diisi) dan entri baru dibuka mulai hari itu - jadi
// hari-hari yang UDAH LEWAT tetap kepakein rate yang berlaku SAAT ITU, nggak
// ikut berubah walau rate master sekarang udah beda.
export interface RateHistoryEntry {
  id: string;
  manpowerId: string;
  dailyRate: number;
  standbyRate: number;
  overtimeRate: number;
  allowance: number;
  // null/undefined = rate DEFAULT employee ini. Terisi = rate ini KHUSUS
  // berlaku utk employee+project ini (lihat lib/rateResolver.ts).
  project?: string | null;
  // Posisi/jabatan di project ini selama periode ini. Satu orang boleh punya
  // >1 posisi di project yang sama (masing-masing gaji sendiri).
  position?: string | null;
  effectiveFrom: string;       // YYYY-MM-DD
  effectiveTo: string | null;  // YYYY-MM-DD, null kalau masih aktif
  isActive: boolean;
  changedBy: string;
  changedAt: string;
}

export interface WarningLetter {
  id: string;
  manpowerId: string;
  manpowerName: string;
  project: string;
  role: string;
  type: 'SP 1' | 'SP 2' | 'SP 3' | 'Blacklist';
  dateIssued: string;
  reason: string;
  status: 'Aktif' | 'Selesai' | 'Batal';
  notes?: string;
  authorizedBy: string;
}

// Tambahkan di file types.ts setelah tipe yang sudah ada

// ============================================================================
// SERTIFIKASI KARYAWAN
// ============================================================================
export interface CertificationEntry {
  id: string;
  employeeId: string;           // ID karyawan (relasi ke Employee/Manpower)
  certificationName: string;    // Nama sertifikat (misal: "K3 Umum", "Welding", dll)
  certificationType: string;    // Jenis sertifikat: "K3", "Keahlian", "Manajemen", "Teknis", "Lainnya"
  issueDate: string;            // Tanggal terbit (YYYY-MM-DD)
  expiryDate: string;           // Tanggal kadaluarsa (YYYY-MM-DD)
  createdAt: string;            // ISO datetime
  updatedAt: string;            // ISO datetime
}

// ============================================================================
// EXTEND CONTEXT - tambahkan di AppContext atau store
// ============================================================================
// Tambahkan di bagian state AppContext:
// certificationHistory: CertificationEntry[];
// setCertificationHistory: React.Dispatch<React.SetStateAction<CertificationEntry[]>>;

// Atau jika menggunakan store terpisah:
export interface CertificationState {
  certificationHistory: CertificationEntry[];
  setCertificationHistory: (certs: CertificationEntry[] | ((prev: CertificationEntry[]) => CertificationEntry[])) => void;
}
// Satu baris riwayat perubahan absensi (dicatat server tiap kali absensi disimpan).
export interface AttendanceLogEntry {
  id: string;
  date: string;
  employeeId: string;
  name: string;
  project: string;
  changes: string;    // mis. "Status: Tidak Hadir → Hadir; Shift: - → Pagi"
  changedBy: string;  // nama user yang mengubah
  createdAt: string;  // ISO datetime
}

// Satu baris Sanksi manpower (Pusat Operasional -> Sanksi). Orangnya boleh
// ada di Database Karyawan (manpowerId terisi) atau tidak (mis. blacklist
// orang luar) - dicocokkan ke Database Karyawan lewat ID, cadangannya NIK.
export interface Sanction {
  id: string;
  manpowerId?: string | null;
  name: string;
  nik?: string | null;
  project: string;
  position?: string | null;
  date: string;            // YYYY-MM-DD - tanggal sanksi
  category: string;        // Findings Category: General Work / WAH / Criminal / ...
  chronology: string;      // Kronologi
  adminSanction: string;   // Sanksi Administratif: Teguran Tertulis / SP1 / SP2 / SP3 / PHK / Blacklist / ...
  fine?: number | null;    // Sanksi Denda (Rp)
  division?: string | null;
  status: 'Aktif' | 'Selesai' | 'Batal';
  attachmentCount: number; // jumlah foto lampiran (fotonya diambil terpisah)
  createdBy?: string | null;
  createdAt?: string;
}
