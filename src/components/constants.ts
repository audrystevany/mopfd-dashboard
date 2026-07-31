export const COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#8b5cf6', '#06b6d4', '#eab308', '#f97316'];

export const STATUS_COLORS = {
  'Hadir': '#16a34a', // emerald-600
  'Standby': '#9333ea', // purple-600
  'Cuti': '#f59e0b', // amber-500
  'Dinas Luar': '#3b82f6', // blue-500
  'Sakit/Izin': '#ef4444', // red-500
  'Tidak Hadir': '#e11d48' // rose-600
};

export interface ProjectRecruitment {
  id: string;
  project: string;
  role: string;
  target: number;
  fulfilled: number;
  status: 'Open' | 'Completed' | 'Delayed';
  priority: 'High' | 'Medium' | 'Low';
  requestedDate: string;
}

export const DEFAULT_PROJECT_RECRUITMENT: ProjectRecruitment[] = [
  {
    id: 'REQ-001',
    project: 'Project Site Alpha',
    role: 'Teknisi Lapangan',
    target: 25,
    fulfilled: 22,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-01'
  },
  {
    id: 'REQ-002',
    project: 'Project Site Alpha',
    role: 'Supervisor',
    target: 5,
    fulfilled: 4,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-05'
  },
  {
    id: 'REQ-003',
    project: 'Project Site Alpha',
    role: 'Safety Officer',
    target: 3,
    fulfilled: 3,
    status: 'Completed',
    priority: 'High',
    requestedDate: '2026-06-10'
  },
  {
    id: 'REQ-004',
    project: 'Project Site Beta',
    role: 'Teknisi Lapangan',
    target: 20,
    fulfilled: 18,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-03'
  },
  {
    id: 'REQ-005',
    project: 'Project Site Beta',
    role: 'Admin Proyek',
    target: 3,
    fulfilled: 3,
    status: 'Completed',
    priority: 'Low',
    requestedDate: '2026-06-08'
  },
  {
    id: 'REQ-006',
    project: 'Project Site Beta',
    role: 'Supervisor',
    target: 4,
    fulfilled: 2,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-12'
  },
  {
    id: 'REQ-007',
    project: 'Project Site Delta',
    role: 'Teknisi Lapangan',
    target: 15,
    fulfilled: 5,
    status: 'Open',
    priority: 'High',
    requestedDate: '2026-06-20'
  },
  {
    id: 'REQ-008',
    project: 'Project Site Delta',
    role: 'Safety Officer',
    target: 2,
    fulfilled: 1,
    status: 'Open',
    priority: 'Medium',
    requestedDate: '2026-06-22'
  },
  {
    id: 'REQ-009',
    project: 'HQ Operations',
    role: 'Admin Proyek',
    target: 2,
    fulfilled: 1,
    status: 'Open',
    priority: 'Low',
    requestedDate: '2026-06-25'
  }
];