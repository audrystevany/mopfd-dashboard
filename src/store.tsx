import React, { createContext, useContext, useState, ReactNode } from 'react';
import { Manpower, Employee, KpiData, WarningLetter, InsuranceData, InvoiceData } from './types';
import { mockManpower, mockKpi, mockInsurance, mockInvoices } from './data';

export type DailyAttendance = {
  date: string;
  records: Manpower[];
};

export const mockWarningLetters: WarningLetter[] = [
  {
    id: 'SP-042/HRD-OP/VI/2026',
    manpowerId: 'MP-001',
    manpowerName: 'Ahmad Subarjo',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    type: 'SP 1',
    dateIssued: '2026-06-15',
    reason: 'Terlambat memasuki lokasi proyek tanpa pemberitahuan tertulis sebanyak 3 kali berturut-turut.',
    status: 'Aktif',
    notes: 'Karyawan diwajibkan memperbaiki absensi dan melaporkan diri ke koordinator site.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  },
  {
    id: 'SP-039/HRD-OP/V/2026',
    manpowerId: 'MP-006',
    manpowerName: 'Farhan Azis',
    project: 'Project Site Beta',
    role: 'Teknisi Lapangan',
    type: 'SP 2',
    dateIssued: '2026-05-20',
    reason: 'Meninggalkan shift malam (mangkir) tanpa pendelegasian atau izin resmi dari supervisor site.',
    status: 'Aktif',
    notes: 'Peringatan keras kedua. Pengulangan pelanggaran berikutnya akan berakibat pada SP 3 / Pemutusan hubungan kerja.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  },
  {
    id: 'SP-022/HRD-OP/XII/2025',
    manpowerId: 'MP-002',
    manpowerName: 'Bambang Tri',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    type: 'SP 1',
    dateIssued: '2025-12-10',
    reason: 'Pelanggaran ringan kepatuhan K3 (tidak menggunakan pelindung kepala / helm safety di area aktif).',
    status: 'Selesai',
    notes: 'Karyawan telah diberi pengarahan safety. Masa aktif peringatan (6 bulan) telah berakhir.',
    authorizedBy: 'Diana Putiri (HR Manager)'
  }
];

const mockEmployees: Employee[] = [
  {
    id: "EMP-001",
    nik: "3174012345678901",
    fullName: "Ahmad Subarjo",
    birthDate: "1998-01-10",
    phone: "08123456789",
    email: "ahmad@gmail.com",

    role: "Teknisi Lapangan",
    project: "Project Site Alpha",

    basicSalary: 5000000,
    overtimeRate: 30000,
  },
  {
    id: "EMP-002",
    nik: "3174012345678902",
    fullName: "Bambang Tri",
    birthDate: "1997-05-12",
    phone: "081298765432",
    email: "bambang@gmail.com",

    role: "Supervisor",
    project: "Project Site Beta",

    basicSalary: 6500000,
    overtimeRate: 35000,
  },
];

interface AppContextType {
  manpowerList: Manpower[];
  setManpowerList: React.Dispatch<React.SetStateAction<Manpower[]>>;
  employees: Employee[];
  setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>;
  attendanceHistory: DailyAttendance[];
  setAttendanceHistory: React.Dispatch<React.SetStateAction<DailyAttendance[]>>;
  kpiList: KpiData[];
  setKpiList: React.Dispatch<React.SetStateAction<KpiData[]>>;
  warningLetters: WarningLetter[];
  setWarningLetters: React.Dispatch<React.SetStateAction<WarningLetter[]>>;
  insuranceList: InsuranceData[];
  setInsuranceList: React.Dispatch<React.SetStateAction<InsuranceData[]>>;
  invoiceList: InvoiceData[];
  setInvoiceList: React.Dispatch<React.SetStateAction<InvoiceData[]>>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>(mockEmployees);
  const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);
  const [attendanceHistory, setAttendanceHistory] = useState<DailyAttendance[]>([]);
  const [kpiList, setKpiList] = useState<KpiData[]>(mockKpi);
  const [warningLetters, setWarningLetters] = useState<WarningLetter[]>(mockWarningLetters);
  const [insuranceList, setInsuranceList] = useState<InsuranceData[]>(mockInsurance);
  const [invoiceList, setInvoiceList] = useState<InvoiceData[]>(mockInvoices);

  return (
    <AppContext.Provider value={{ 
      employees,
      setEmployees,
      manpowerList, 
      setManpowerList, 
      attendanceHistory, 
      setAttendanceHistory, 
      kpiList, 
      setKpiList,
      warningLetters,
      setWarningLetters,
      insuranceList,
      setInsuranceList,
      invoiceList,
      setInvoiceList
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}