import { AbsensiData, InsuranceData, InvoiceData, KpiData, RecruitmentData, SalaryData, Manpower } from "./types";

export const mockAbsensi: AbsensiData[] = [
  { status: 'Hadir', count: 850 },
  { status: 'Cuti', count: 45 },
  { status: 'Dinas Luar', count: 30 },
  { status: 'Sakit/Izin', count: 75 },
];

export const mockKpi: KpiData[] = [
  { id: '1', name: 'Budi Santoso', score: 98, trend: 'up' },
  { id: '2', name: 'Siti Aminah', score: 95, trend: 'up' },
  { id: '3', name: 'Agus Wijaya', score: 92, trend: 'flat' },
  { id: '4', name: 'Rina Kusuma', score: 88, trend: 'down' },
  { id: '5', name: 'Dewi Lestari', score: 85, trend: 'flat' },
];

export const mockSalary: SalaryData[] = [
  { month: 'Jan', budget: 500, actual: 480 },
  { month: 'Feb', budget: 500, actual: 490 },
  { month: 'Mar', budget: 520, actual: 515 },
  { month: 'Apr', budget: 520, actual: 530 },
  { month: 'May', budget: 550, actual: 540 },
  { month: 'Jun', budget: 550, actual: 545 },
];

export const mockInsurance: InsuranceData[] = [
  { manpowerId: 'MP-001', manpowerName: 'Ahmad Subarjo', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-15' },
  { manpowerId: 'MP-002', manpowerName: 'Bambang Tri', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Masa Tenggang', lastChecked: '2026-07-10' },
  { manpowerId: 'MP-003', manpowerName: 'Cahyo Utomo', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-18' },
  { manpowerId: 'MP-004', manpowerName: 'Dedi Kurniawan', bpjsKetenagakerjaan: 'Tidak Aktif', bpjsKesehatan: 'Tidak Aktif', lastChecked: '2026-05-02' },
  { manpowerId: 'MP-005', manpowerName: 'Eko Prasetyo', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-20' },
  { manpowerId: 'MP-006', manpowerName: 'Farhan Azis', bpjsKetenagakerjaan: 'Masa Tenggang', bpjsKesehatan: 'Aktif', lastChecked: '2026-06-28' },
  { manpowerId: 'MP-007', manpowerName: 'Gilang Ramadhan', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-22' },
  { manpowerId: 'MP-008', manpowerName: 'Hendra Wijaya', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-12' },
  { manpowerId: 'MP-009', manpowerName: 'Indra Hermawan', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Masa Tenggang', lastChecked: '2026-07-05' },
  { manpowerId: 'MP-010', manpowerName: 'Joko Susilo', bpjsKetenagakerjaan: 'Aktif', bpjsKesehatan: 'Aktif', lastChecked: '2026-07-19' },
];

export const mockInvoices: InvoiceData[] = [
  { id: 'INV-1', tanggal: '2026-04-24', kodeProject: 'ICN069i', rekTujuan: 'BCA Ikagi', fixCost: 5950000, varCost: 0, remark: 'Termin I', status: 'Sudah Terbayar' },
  { id: 'INV-2', tanggal: '2026-05-04', kodeProject: 'SYC251', rekTujuan: 'BCA Ikagi', fixCost: 6710000, varCost: 0, remark: 'Termin III', status: 'Sudah Terbayar' },
  { id: 'INV-3', tanggal: '2026-05-18', kodeProject: 'XUD130Di', rekTujuan: 'Mandiri Ikagi', fixCost: 6073600, varCost: 300000, remark: 'Monthly Payment Mei 2026', status: 'Sudah Terbayar' },
  { id: 'INV-4', tanggal: '2026-03-12', kodeProject: 'MMB018i', rekTujuan: 'BCA Ikagi', fixCost: 26038478, varCost: 0, remark: 'Termin V', status: 'Belum Terbayar' },
];

export const mockRecruitment: RecruitmentData[] = [
  { role: 'Teknisi Lapangan', target: 50, fulfilled: 45 },
  { role: 'Supervisor', target: 10, fulfilled: 8 },
  { role: 'Admin Proyek', target: 5, fulfilled: 5 },
  { role: 'Safety Officer', target: 8, fulfilled: 4 },
];

export const mockManpower: Manpower[] = [
  { id: 'MP-001', name: 'Ahmad Subarjo', role: 'Teknisi Lapangan', project: 'Project Site Alpha', employeeType: 'Bulanan', status: 'Hadir', overtimeHours: 2, basicSalary: 4500000, allowance: 750000, overtimeRate: 30000 },
  { id: 'MP-002', name: 'Bambang Tri', role: 'Teknisi Lapangan', project: 'Project Site Alpha', employeeType: 'Harian', status: 'Hadir', overtimeHours: 0, basicSalary: 4500000, allowance: 500000, overtimeRate: 15000, dailyRate: 150000, standbyRate: 75000 },
  { id: 'MP-003', name: 'Cahyo Utomo', role: 'Supervisor', project: 'Project Site Beta', employeeType: 'Bulanan', status: 'Cuti', overtimeHours: 0, basicSalary: 6500000, allowance: 1200000, overtimeRate: 45000 },
  { id: 'MP-004', name: 'Dedi Kurniawan', role: 'Teknisi Lapangan', project: 'Project Site Delta', employeeType: 'Harian', status: 'Dinas Luar', overtimeHours: 4, basicSalary: 4800000, allowance: 800000, overtimeRate: 15000, dailyRate: 170000, standbyRate: 75000 },
  { id: 'MP-005', name: 'Eko Prasetyo', role: 'Safety Officer', project: 'Project Site Alpha', employeeType: 'Bulanan', status: 'Hadir', overtimeHours: 1, basicSalary: 5500000, allowance: 1000000, overtimeRate: 40000 },
  { id: 'MP-006', name: 'Farhan Azis', role: 'Teknisi Lapangan', project: 'Project Site Beta', employeeType: 'Harian', status: 'Sakit/Izin', overtimeHours: 0, basicSalary: 4500000, allowance: 500000, overtimeRate: 15000, dailyRate: 150000, standbyRate: 75000 },
  { id: 'MP-007', name: 'Gilang Ramadhan', role: 'Admin Proyek', project: 'HQ Operations', employeeType: 'Bulanan', status: 'Hadir', overtimeHours: 0, basicSalary: 5000000, allowance: 900000, overtimeRate: 35000 },
  { id: 'MP-008', name: 'Hendra Wijaya', role: 'Teknisi Lapangan', project: 'Project Site Delta', employeeType: 'Harian', status: 'Hadir', overtimeHours: 3, basicSalary: 4500000, allowance: 750000, overtimeRate: 20000, dailyRate: 200000, standbyRate: 75000 },
  { id: 'MP-009', name: 'Indra Hermawan', role: 'Supervisor', project: 'Project Site Alpha', employeeType: 'Bulanan', status: 'Hadir', overtimeHours: 2, basicSalary: 6500000, allowance: 1500000, overtimeRate: 45000 },
  { id: 'MP-010', name: 'Joko Susilo', role: 'Teknisi Lapangan', project: 'Project Site Beta', employeeType: 'Harian', status: 'Cuti', overtimeHours: 0, basicSalary: 4500000, allowance: 500000, overtimeRate: 20000, dailyRate: 200000, standbyRate: 75000 },
];