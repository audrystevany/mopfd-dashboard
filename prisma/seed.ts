import "dotenv/config";
import { prisma } from "../lib/prisma";

// ============================================================================
// Seed DATA DUMMY untuk DEVELOPMENT. Semua data di sini PALSU:
//   - NIK diawali 9999 (bukan kode provinsi yang ada)
//   - email @contoh.test, No. HP 0812-0000-xxxx
// jadi development tidak perlu (dan jangan) pakai data karyawan asli.
//
// Isi: referensi role & project, info proyek, karyawan Harian & Bulanan,
// penugasan proyek, riwayat jabatan, Gaji & Posisi per project (rate harian
// & gaji bulanan, termasuk 1 orang dengan 2 posisi), absensi 30 hari terakhir,
// BPJS, Surat Peringatan, dan Sanksi.
//
// Pengaman - seed DITOLAK kalau:
//   1. NODE_ENV=production
//   2. nama database tidak mengandung "dev", "test", atau "local"
//   3. database sudah berisi data (karyawan/manpower/absensi/proyek/referensi)
//
// Cara pakai: npm run db:seed   (akun admin dibuat terpisah: npx tsx prisma/createAdmin.ts EMAIL)
// ============================================================================

function guard() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Seed DITOLAK: NODE_ENV=production. Seed hanya untuk database development.");
  }
  const url = process.env.DATABASE_URL?.replace(/^"|"$/g, "");
  if (!url) throw new Error("DATABASE_URL belum diisi di .env.");
  const dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/dev|test|local/i.test(dbName)) {
    throw new Error(`Seed DITOLAK: nama database "${dbName}" tidak mengandung dev/test/local. Pakai database development (mis. mopfd_dashboard_development).`);
  }
  return dbName;
}

// PRNG deterministik - hasil seed selalu sama tiap dijalankan.
let rngState = 20261218;
const rand = () => {
  rngState |= 0; rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const now = new Date().toISOString();
const BY = "Seed Data (dummy)";

// ---------------------------------------------------------------- data ----

const ROLES = ["Helper", "Helper Experience", "Teknisi", "Lead Teknisi", "Waspang", "HSE Officer", "Site Manager"];

const PROJECTS = [
  { name: "DEMO-01 PLTS Atap Cikarang", manager: "Rudi Hartono", divisi: "EPC", status: "Sedang Berjalan", start: 75, end: -45, budget: 450_000_000 },
  { name: "DEMO-02 PLTS Atap Karawang", manager: "Sinta Wulandari", divisi: "EPC", status: "Sedang Berjalan", start: 40, end: -80, budget: 320_000_000 },
  { name: "DEMO-03 Cleaning PV Bekasi", manager: "Agus Prasetyo", divisi: "Service", status: "Sedang Berjalan", start: 60, end: -30, budget: 120_000_000 },
  { name: "DEMO-04 Panel Kontrol Cibitung", manager: "Dewi Lestari", divisi: "Control", status: "Belum Mulai", start: -10, end: -100, budget: 200_000_000 },
];

interface SeedPerson {
  name: string;
  type: "Harian" | "Bulanan";
  // [project index, posisi, tarif harian / gaji bulanan]
  posts: [number, string, number][];
}

const PEOPLE: SeedPerson[] = [
  { name: "Andi Saputra", type: "Harian", posts: [[0, "Lead Teknisi", 250_000]] },
  { name: "Bayu Firmansyah", type: "Harian", posts: [[0, "Teknisi", 200_000]] },
  { name: "Cahyo Nugroho", type: "Harian", posts: [[0, "Helper", 150_000], [2, "Helper Experience", 170_000]] },
  { name: "Dimas Ramadhan", type: "Harian", posts: [[0, "Helper Experience", 170_000]] },
  { name: "Eko Wibowo", type: "Harian", posts: [[1, "Lead Teknisi", 260_000]] },
  { name: "Fajar Hidayat", type: "Harian", posts: [[1, "Teknisi", 200_000]] },
  // satu orang, dua posisi di project yang sama (gaji beda per posisi)
  { name: "Gilang Pratama", type: "Harian", posts: [[1, "Helper", 150_000], [1, "Teknisi", 195_000]] },
  { name: "Hendra Kurniawan", type: "Harian", posts: [[2, "Teknisi", 190_000]] },
  { name: "Irfan Maulana", type: "Harian", posts: [[2, "Helper", 145_000]] },
  { name: "Joko Santoso", type: "Harian", posts: [[2, "Helper", 145_000]] },
  { name: "Kurnia Sari", type: "Bulanan", posts: [[0, "HSE Officer", 6_500_000]] },
  { name: "Lukman Hakim", type: "Bulanan", posts: [[1, "Waspang", 7_000_000]] },
  { name: "Maya Anggraini", type: "Bulanan", posts: [[2, "HSE Officer", 6_200_000]] },
  { name: "Nanda Putra", type: "Bulanan", posts: [[0, "Site Manager", 12_000_000], [1, "Site Manager", 12_000_000]] },
];

async function main() {
  const dbName = guard();

  const [emp, mp, att, meta, ref] = await Promise.all([
    prisma.employee.count(), prisma.manpower.count(), prisma.attendanceRecord.count(),
    prisma.projectMeta.count(), prisma.referenceList.count(),
  ]);
  if (emp + mp + att + meta + ref > 0) {
    throw new Error(
      `Seed DITOLAK: database "${dbName}" sudah berisi data (karyawan ${emp}, manpower ${mp}, absensi ${att}, proyek ${meta}, referensi ${ref}).\n` +
      "Seed hanya jalan di database kosong. Kosongkan dulu database DEVELOPMENT dengan npm run db:reset:dev (lihat docs/DATABASE.md)."
    );
  }

  console.log(`Seeding data dummy ke "${dbName}"...`);

  await prisma.referenceList.createMany({
    data: [...ROLES.map((value) => ({ type: "role", value })), ...PROJECTS.map((p) => ({ type: "project", value: p.name }))],
  });

  await prisma.projectMeta.createMany({
    data: PROJECTS.map((p) => ({
      projectName: p.name, manager: p.manager, divisi: p.divisi, status: p.status,
      dateStart: ymd(daysAgo(p.start)), dateEnd: ymd(daysAgo(p.end)), budget: p.budget,
    })),
  });

  const employees: any[] = [], manpower: any[] = [], placements: any[] = [], roles: any[] = [];
  const rates: any[] = [], salaries: any[] = [], insurance: any[] = [];
  // Orang + project + posisi yang aktif - dasar absensi.
  const roster: { id: string; name: string; type: string; project: string; position: string; start: number }[] = [];

  PEOPLE.forEach((p, i) => {
    const n = i + 1;
    const id = `EMP-${String(n).padStart(3, "0")}`;
    const [firstProject, firstPos, firstRate] = p.posts[0];
    const isHarian = p.type === "Harian";
    const birth = new Date(1975 + Math.floor(rand() * 26), Math.floor(rand() * 12), 1 + Math.floor(rand() * 27));

    employees.push({
      employeeId: id,
      nik: `9999${String(10_000_000_000 + n * 7_919).padStart(12, "0")}`,
      fullName: p.name,
      birthDate: ymd(birth),
      phone: `08120000${String(n).padStart(4, "0")}`,
      email: `${p.name.toLowerCase().split(" ")[0]}.${n}@contoh.test`,
      address: `Jl. Contoh No. ${n}, ${pick(["Bekasi", "Karawang", "Cikarang", "Bogor", "Depok"])}`,
      emergencyContactPhone: `08130000${String(n).padStart(4, "0")}`,
      employeeType: p.type,
      ...(isHarian
        ? { dailyRate: firstRate, standbyRate: Math.round(firstRate * 0.5), overtimeRate: 25_000, allowance: 30_000 }
        : { basicSalary: firstRate, standbyRate: 100_000, overtimeRate: 40_000, allowance: 50_000 }),
    });

    manpower.push({
      employeeId: id, name: p.name, role: firstPos, project: PROJECTS[firstProject].name, employeeType: p.type,
      status: "Hadir", dailyRate: isHarian ? firstRate : 0, basicSalary: isHarian ? 0 : firstRate,
      standbyRate: isHarian ? Math.round(firstRate * 0.5) : 100_000, overtimeRate: isHarian ? 25_000 : 40_000,
      allowance: isHarian ? 30_000 : 50_000,
    });

    roles.push({ entryId: `ROLE-${id}`, employeeId: id, role: firstPos, dateStart: ymd(daysAgo(70)), isActive: true });

    const projectIdx = Array.from(new Set(p.posts.map(([pi]) => pi)));
    projectIdx.forEach((pi) => {
      const start = Math.min(PROJECTS[pi].start, 60);
      placements.push({ entryId: `PLC-${id}-${pi}`, employeeId: id, project: PROJECTS[pi].name, dateStart: ymd(daysAgo(start)), isActive: true });
    });

    p.posts.forEach(([pi, position, amount], k) => {
      const project = PROJECTS[pi].name;
      const start = Math.min(PROJECTS[pi].start, 60);
      const base = { employeeId: id, project, position, effectiveFrom: ymd(daysAgo(start)), effectiveTo: ymd(daysAgo(-180)), isActive: true, changedBy: BY, changedAt: now };
      if (isHarian) {
        rates.push({ ...base, entryId: `RATE-${id}-${pi}-${k}`, dailyRate: amount, standbyRate: Math.round(amount * 0.5), overtimeRate: 25_000, allowance: 30_000 });
      } else {
        salaries.push({ ...base, entryId: `SAL-${id}-${pi}-${k}`, amount, standbyRate: 100_000, overtimeRate: 40_000, allowance: 50_000, reason: "Gaji awal (dummy)" });
      }
      roster.push({ id, name: p.name, type: p.type, project, position, start });
    });

    insurance.push({
      employeeId: id, employeeName: p.name,
      bpjsKetenagakerjaan: rand() < 0.85 ? "Aktif" : "Tidak Aktif",
      bpjsKesehatan: rand() < 0.9 ? "Aktif" : "Tidak Aktif",
      lastChecked: ymd(daysAgo(Math.floor(rand() * 20))),
    });
  });

  await prisma.employee.createMany({ data: employees });
  await prisma.manpower.createMany({ data: manpower });
  await prisma.roleHistoryEntry.createMany({ data: roles });
  await prisma.projectPlacementEntry.createMany({ data: placements });
  await prisma.rateHistoryEntry.createMany({ data: rates });
  await prisma.salaryHistoryEntry.createMany({ data: salaries });
  await prisma.insuranceData.createMany({ data: insurance });

  // Absensi 30 hari terakhir (Minggu libur). Orang dengan 2 posisi di project
  // yang sama cuma punya 1 absensi per hari (posisinya gantian).
  const attendance: any[] = [];
  for (let d = 30; d >= 1; d--) {
    const date = daysAgo(d);
    if (date.getDay() === 0) continue;
    const seen = new Set<string>();
    for (const r of roster) {
      if (d > r.start) continue;
      const key = `${r.id}|${r.project}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const positions = roster.filter((x) => x.id === r.id && x.project === r.project).map((x) => x.position);
      const roll = rand();
      const status = roll < 0.85 ? "Hadir" : roll < 0.9 ? "Standby" : roll < 0.93 ? "Cuti" : "Tidak Hadir";
      const working = status === "Hadir" || status === "Standby";
      attendance.push({
        date: ymd(date), employeeId: r.id, name: r.name, role: pick(positions), project: r.project, employeeType: r.type,
        status,
        shift: status === "Hadir" ? (rand() < 0.8 ? "Pagi & Siang" : pick(["Pagi", "Siang"])) : null,
        overtimeHours: working && rand() < 0.2 ? pick([1, 2, 3]) : 0,
        allowanceGiven: working && rand() < 0.6,
        updatedBy: BY,
      });
    }
  }
  await prisma.attendanceRecord.createMany({ data: attendance });

  await prisma.warningLetter.create({
    data: {
      letterId: "SP-DEMO-001", employeeId: "EMP-009", employeeName: "Irfan Maulana", project: PROJECTS[2].name, role: "Helper",
      type: "SP 1", dateIssued: ymd(daysAgo(12)), reason: "Terlambat masuk kerja 3 kali dalam seminggu (data dummy)",
      status: "Aktif", authorizedBy: "Agus Prasetyo",
    },
  });

  await prisma.sanction.createMany({
    data: [
      {
        sanctionId: "SNK-DEMO-001", employeeId: "EMP-004", name: "Dimas Ramadhan", nik: employees[3].nik,
        project: PROJECTS[0].name, position: "Helper Experience", date: ymd(daysAgo(8)), category: "WAH",
        chronology: "Tidak mengaitkan hook lanyard ke lifeline saat bekerja di atap (data dummy)",
        adminSanction: "SP1", fine: 200_000, division: "EPC", status: "Aktif", createdBy: BY,
      },
      {
        sanctionId: "SNK-DEMO-002", employeeId: null, name: "Contoh Orang Luar", nik: "9999000000000001",
        project: PROJECTS[1].name, position: "Helper", date: ymd(daysAgo(25)), category: "General Work",
        chronology: "Pindah ke EPC lain saat project sedang berjalan (data dummy)",
        adminSanction: "Blacklist", fine: null, division: "EPC", status: "Aktif", createdBy: BY,
      },
    ],
  });

  console.log(`Selesai: ${employees.length} karyawan, ${PROJECTS.length} proyek, ${rates.length + salaries.length} periode gaji/posisi, ${attendance.length} absensi.`);
  console.log("Akun login dibuat terpisah: npx tsx prisma/createAdmin.ts EMAIL");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
