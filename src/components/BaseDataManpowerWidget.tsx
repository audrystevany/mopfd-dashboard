import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Search, Edit2, Check, X, Plus, Filter,
  Coins, Download, AlertCircle, CheckCircle2, Trash2,
  XCircle, Settings, UserPlus, UserCheck
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { Role, Manpower, Employee } from '../types';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';

export function BaseDataManpowerWidget({ role, detailed = false, onNavigate }: { role: Role; detailed?: boolean; onNavigate?: () => void }) {
  // employees = master data (Database Karyawan) -> single source of truth
  // manpowerList = data payroll/finansial yang berelasi 1:1 ke employees via id
  const { manpowerList, setManpowerList, employees, setEmployees } = useAppContext();

  useEffect(() => {
    loadManpower();
  }, []);

  async function loadManpower() {
    try {
      const res = await fetch("http://localhost:3000/api/manpower", {
        headers: {
          "x-user-role": "HR & Payroll Mgr",
        },
      });

      const data = await res.json();

      setManpowerList(data);
    } catch (err) {
      console.error(err);
    }
  }

  // Search and Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("Semua");

  // Notification Toast
  const [notification, setNotification] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    basicSalary: number;
    overtimeRate: number;
    role: string;
    project: string;
  }>({
    basicSalary: 0,
    overtimeRate: 0,
    role: "",
    project: ""
  });

  // Reference Data State
  const [availableRoles, setAvailableRoles] = useState<string[]>([
    "Teknisi Lapangan", "Supervisor", "Admin Proyek", "Safety Officer"
  ]);
  const [availableProjects, setAvailableProjects] = useState<string[]>([
    "Project Site Alpha", "Project Site Beta", "Project Site Delta", "HQ Operations"
  ]);

  // Settings UI State
  const [showSettings, setShowSettings] = useState(false);
  const [newRoleInput, setNewRoleInput] = useState("");
  const [newProjectInput, setNewProjectInput] = useState("");

  const handleAddRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (newRoleInput.trim() && !availableRoles.includes(newRoleInput.trim())) {
      setAvailableRoles([...availableRoles, newRoleInput.trim()]);
      setNewRoleInput("");
      triggerNotification(`Role "${newRoleInput.trim()}" berhasil ditambahkan.`);
    }
  };

  const handleRemoveRole = (roleToRemove: string) => {
    setAvailableRoles(availableRoles.filter(r => r !== roleToRemove));
    triggerNotification(`Role "${roleToRemove}" berhasil dihapus.`);
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectInput.trim() && !availableProjects.includes(newProjectInput.trim())) {
      setAvailableProjects([...availableProjects, newProjectInput.trim()]);
      setNewProjectInput("");
      triggerNotification(`Project "${newProjectInput.trim()}" berhasil ditambahkan.`);
    }
  };

  const handleRemoveProject = (projectToRemove: string) => {
    setAvailableProjects(availableProjects.filter(p => p !== projectToRemove));
    triggerNotification(`Project "${projectToRemove}" berhasil dihapus.`);
  };

  // ------------------------------------------------------------------
  // "ATUR GAJI" — menggantikan form "Tambah Manpower" lama.
  // Tidak lagi input nama/KTP baru dari nol. Admin cuma MEMILIH karyawan
  // yang sudah terdaftar di Database Karyawan (employees) dan belum
  // punya data payroll, lalu isi nominal gajinya saja.
  // ------------------------------------------------------------------
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [assignBasicSalary, setAssignBasicSalary] = useState("4500000");
  const [assignOvertimeRate, setAssignOvertimeRate] = useState("30000");
  const [assignRole, setAssignRole] = useState("");
  const [assignProject, setAssignProject] = useState("");

  // Karyawan yang sudah ada di Database Karyawan TAPI belum punya record payroll
  const unassignedEmployees = useMemo(
    () => employees.filter((e) => !manpowerList.some((m) => m.id === e.id)),
    [employees, manpowerList]
  );

  const filteredUnassigned = unassignedEmployees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(employeeSearchQuery.toLowerCase()) ||
      e.nik.includes(employeeSearchQuery)
  );

  const selectedEmployee = employees.find((e) => e.id === selectedEmployeeId) || null;

  useEffect(() => {
    if (selectedEmployee) {
      setAssignRole(selectedEmployee.role || availableRoles[0] || "");
      setAssignProject(selectedEmployee.project || availableProjects[0] || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmployeeId]);

  const resetAssignForm = () => {
    setEmployeeSearchQuery("");
    setSelectedEmployeeId(null);
    setAssignBasicSalary("4500000");
    setAssignOvertimeRate("30000");
    setAssignRole(availableRoles[0] || "");
    setAssignProject(availableProjects[0] || "");
  };

  const triggerNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const formatIDR = (num: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);
  };

  if (!detailed) {
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="mb-0">Base Data Manpower</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Gaji & Overtime</span>
          </div>
          <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">Master DB</span>
        </div>

        <div className="space-y-4 mt-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500 font-medium">Total Karyawan</span>
            <span className="font-bold text-slate-900 font-mono">{manpowerList.length} org</span>
          </div>
          <div className="flex justify-between items-center text-xs border-b border-slate-100 pb-3">
            <span className="text-slate-500 font-medium">Rata-rata Rate Overtime</span>
            <span className="font-bold text-amber-600 font-mono">
              {formatIDR(
                Math.round(
                  manpowerList.reduce(
                    (acc, curr) => acc + (curr.overtimeRate ?? 0),
                    0
                  ) / (manpowerList.length || 1)
                )
              )}/jam
            </span>
          </div>

          <button
            onClick={onNavigate}
            className="w-full flex items-center justify-center py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all gap-1.5 shadow-sm mt-1"
          >
            <Users className="w-3.5 h-3.5" />
            Kelola Base Data
          </button>
        </div>
      </Card>
    );
  }

  const handleStartEdit = (m: Manpower) => {
    const emp = employees.find((e) => e.id === m.id);
    setEditingId(m.id);
    setEditForm({
      basicSalary: m.basicSalary || 0,
      overtimeRate: m.overtimeRate || 0,
      role: emp?.role ?? m.role,
      project: emp?.project ?? m.project
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = (id: string) => {
    // Update record payroll (gaji, rate, role, project)
    setManpowerList(prev => prev.map(m => {
      if (m.id === id) {
        return {
          ...m,
          basicSalary: editForm.basicSalary,
          overtimeRate: editForm.overtimeRate,
          role: editForm.role,
          project: editForm.project
        };
      }
      return m;
    }));

    // Role & Project adalah data employment -> sinkronkan balik ke master
    // Database Karyawan (employees) juga, supaya kedua tabel tetap konsisten.
    setEmployees(prev => prev.map(e => {
      if (e.id === id) {
        return { ...e, role: editForm.role, project: editForm.project };
      }
      return e;
    }));

    setEditingId(null);
    triggerNotification("Data base manpower berhasil diperbarui!");
  };

  // Assign payroll ke karyawan yang SUDAH ADA di Database Karyawan.
  // Tidak membuat identitas baru -- hanya menambahkan record payroll yang
  // berelasi 1:1 via id/nik ke tabel employees.
  const handleAssignPayroll = (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedEmployeeId || !selectedEmployee) {
      triggerNotification("Pilih karyawan dari Database Karyawan terlebih dahulu!", "error");
      return;
    }
    if (!assignRole || !assignProject) {
      triggerNotification("Pilih Jabatan dan Proyek terlebih dahulu!", "error");
      return;
    }

    const newItem: Manpower = {
      id: selectedEmployee.id,
      name: selectedEmployee.fullName,
      role: assignRole,
      project: assignProject,
      status: 'Hadir',
      overtimeHours: 0,
      basicSalary: parseInt(assignBasicSalary) || 0,
      overtimeRate: parseInt(assignOvertimeRate) || 0
    };

    // Jabatan & Proyek adalah data employment -> sinkronkan balik ke master
    // Database Karyawan (employees) juga, supaya kedua tabel tetap konsisten.
    setEmployees((prev) => prev.map((emp) => (
      emp.id === selectedEmployee.id ? { ...emp, role: assignRole, project: assignProject } : emp
    )));

    fetch("http://localhost:3000/api/manpower", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-role": "Super Admin",
      },
      body: JSON.stringify(newItem),
    })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal menyimpan");
        return res.json();
      })
      .then((saved) => {
        setManpowerList((prev) => [saved, ...prev]);
        resetAssignForm();
        setShowAssignForm(false);
        triggerNotification(`Gaji untuk ${selectedEmployee.fullName} berhasil disimpan ke database!`);
      })
      .catch((err) => {
        console.error(err);
        // Backend belum jalan -> tetap update lokal supaya alur kerja tidak
        // buntu, tapi kasih tahu belum ke-persist ke server.
        setManpowerList((prev) => [newItem, ...prev]);
        resetAssignForm();
        setShowAssignForm(false);
        triggerNotification("Tersimpan di tampilan, tapi GAGAL disimpan ke server (cek backend).", "error");
      });
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Hapus data GAJI ${name} dari payroll? (Data pribadi di Database Karyawan tidak akan terhapus)`)) {
      setManpowerList(prev => prev.filter(m => m.id !== id));
      triggerNotification(`Data payroll ${name} telah dihapus. Karyawan masih ada di Database Karyawan.`);
    }
  };

  const handleExportCSV = () => {
    try {
      const headers = "ID,Nama,Jabatan,Proyek,Gaji Pokok,Rate Lembur/Jam\n";
      const rows = filteredListForExport().map(row =>
        `${row.id},"${row.name}","${row.role}","${row.project}",${row.basicSalary},${row.overtimeRate}`
      ).join("\n");

      const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `BASE_DATA_MANPOWER_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      triggerNotification("Berhasil mengekspor base data ke format Excel/CSV!");
    } catch (e) {
      triggerNotification("Gagal ekspor data.", "error");
    }
  };

  // Gabungkan (JOIN) setiap record payroll dengan data master di employees.
  // Nama/ID/Role/Project SELALU diambil dari employees kalau ada -- bukan
  // dari copy statis di Manpower -- supaya tidak ada dua sumber kebenaran.
  const joinedList = manpowerList.map((m) => {
    const emp = employees.find((e) => e.id === m.id);
    return {
      ...m,
      name: emp?.fullName ?? m.name,
      role: emp?.role ?? m.role,
      project: emp?.project ?? m.project,
      nik: emp?.nik,
    };
  });

  function filteredListForExport() {
    return joinedList.filter(m => {
      const matchesSearch =
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.role.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesProject = projectFilter === "Semua" || m.project === projectFilter;
      return matchesSearch && matchesProject;
    });
  }

  // Filtered List (sudah di-join dengan employees)
  const filteredList = filteredListForExport();

  // Calculate Metrics
  const totalHeadcount = filteredList.length;
  const totalBaseSalary = filteredList.reduce((acc, curr) => acc + (curr.basicSalary || 0), 0);
  const avgOvertimeRate = filteredList.length > 0
    ? Math.round(filteredList.reduce((acc, curr) => acc + (curr.overtimeRate || 0), 0) / filteredList.length)
    : 0;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className={cn(
          "fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border text-xs font-bold flex items-center space-x-2 animate-bounce transition-all",
          notification.type === 'success'
            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
            : "bg-rose-50 border-rose-200 text-rose-800"
        )}>
          {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
          <span>{notification.text}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Headcount</p>
            <h3 className="text-lg font-bold text-slate-900">{totalHeadcount} Karyawan</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Gaji Pokok</p>
            <h3 className="text-lg font-bold text-slate-900">{formatIDR(totalBaseSalary)}</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Rata-rata Rate Overtime</p>
            <h3 className="text-lg font-bold text-slate-900">{formatIDR(avgOvertimeRate)} /jam</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center space-x-4">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Belum Punya Gaji</p>
            <h3 className="text-lg font-bold text-slate-900">{unassignedEmployees.length} Karyawan</h3>
          </div>
        </div>
      </div>

      {/* Main Database Table Container */}
      <Card>
        {/* Card Header Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-4 gap-3">
          <div>
            <CardTitle className="mb-0">Base Data Keuangan & Payroll Manpower</CardTitle>
            <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Database & Financial Variables</span>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleExportCSV}
              className="flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              Export CSV
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
            >
              <Settings className="w-3.5 h-3.5 text-slate-600" />
              Kelola Role & Project
            </button>
            <button
              onClick={() => setShowAssignForm(!showAssignForm)}
              className="flex items-center px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors gap-1 shadow-sm"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Atur Gaji
            </button>
          </div>
        </div>

        {/* Search, Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4">
          {/* Search Box */}
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari berdasarkan nama, ID, jabatan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-semibold"
            />
          </div>

          {/* Project Filter */}
          <div className="flex items-center space-x-1.5 w-full sm:w-auto justify-end">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded p-1.5 focus:outline-none font-bold cursor-pointer"
            >
              <option value="Semua">Semua Lokasi Proyek</option>
              {availableProjects.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Settings Form */}
        {showSettings && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 space-y-4">
            <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-2">Kelola Referensi Role & Project</h4>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Manage Roles */}
              <div>
                <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-2">Daftar Role / Jabatan</h5>
                <ul className="space-y-2 mb-3 max-h-32 overflow-y-auto">
                  {availableRoles.map(r => (
                    <li key={r} className="flex items-center justify-between bg-white px-2 py-1.5 rounded border border-slate-100 text-xs font-semibold text-slate-700">
                      {r}
                      <button onClick={() => handleRemoveRole(r)} className="text-slate-400 hover:text-rose-600 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                  {availableRoles.length === 0 && (
                    <li className="text-[10px] text-slate-400 text-center py-2">Belum ada role</li>
                  )}
                </ul>
                <form onSubmit={handleAddRole} className="flex gap-2">
                  <input
                    type="text"
                    value={newRoleInput}
                    onChange={(e) => setNewRoleInput(e.target.value)}
                    placeholder="Tambah Role Baru..."
                    className="flex-1 bg-white border border-slate-200 p-1.5 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <button type="submit" className="px-2.5 py-1.5 bg-slate-900 text-white rounded text-xs font-bold hover:bg-slate-800 transition-colors">
                    Tambah
                  </button>
                </form>
              </div>

              {/* Manage Projects */}
              <div>
                <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-2">Daftar Lokasi Proyek</h5>
                <ul className="space-y-2 mb-3 max-h-32 overflow-y-auto">
                  {availableProjects.map(p => (
                    <li key={p} className="flex items-center justify-between bg-white px-2 py-1.5 rounded border border-slate-100 text-xs font-semibold text-slate-700">
                      {p}
                      <button onClick={() => handleRemoveProject(p)} className="text-slate-400 hover:text-rose-600 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                  {availableProjects.length === 0 && (
                    <li className="text-[10px] text-slate-400 text-center py-2">Belum ada project</li>
                  )}
                </ul>
                <form onSubmit={handleAddProject} className="flex gap-2">
                  <input
                    type="text"
                    value={newProjectInput}
                    onChange={(e) => setNewProjectInput(e.target.value)}
                    placeholder="Tambah Project Baru..."
                    className="flex-1 bg-white border border-slate-200 p-1.5 rounded text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <button type="submit" className="px-2.5 py-1.5 bg-slate-900 text-white rounded text-xs font-bold hover:bg-slate-800 transition-colors">
                    Tambah
                  </button>
                </form>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors font-bold text-xs"
              >
                Tutup Referensi
              </button>
            </div>
          </div>
        )}

        {/* ATUR GAJI: pilih dari Database Karyawan yang belum punya payroll */}
        {showAssignForm && (
          <form onSubmit={handleAssignPayroll} className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 space-y-3 text-xs font-semibold">
            <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-2 mb-2">
              Atur Gaji Karyawan (dari Database Karyawan)
            </h4>

            {!selectedEmployee ? (
              <div>
                <label className="block text-[10px] uppercase text-slate-500 mb-1">
                  Cari & Pilih Karyawan ({unassignedEmployees.length} belum punya gaji)
                </label>
                <div className="relative mb-2">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari nama atau NIK..."
                    value={employeeSearchQuery}
                    onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                    className="pl-9 pr-3 py-2 w-full bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <ul className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                  {filteredUnassigned.map((emp) => (
                    <li key={emp.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeId(emp.id)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors flex items-center justify-between"
                      >
                        <span>
                          <span className="font-bold text-slate-800 block">{emp.fullName}</span>
                          <span className="text-[10px] text-slate-400">{emp.id} · {emp.nik}</span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                    </li>
                  ))}
                  {filteredUnassigned.length === 0 && (
                    <li className="text-center py-4 text-[10px] text-slate-400">
                      {unassignedEmployees.length === 0
                        ? "Semua karyawan di Database Karyawan sudah punya data gaji."
                        : "Tidak ada karyawan yang cocok dengan pencarian."}
                    </li>
                  )}
                </ul>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                  <div>
                    <span className="font-bold text-slate-800 block">{selectedEmployee.fullName}</span>
                    <span className="text-[10px] text-slate-500">
                      {selectedEmployee.id} · {selectedEmployee.nik}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEmployeeId(null)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Ganti karyawan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Jabatan</label>
                    <select
                      required
                      value={assignRole}
                      onChange={(e) => setAssignRole(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold cursor-pointer"
                    >
                      {availableRoles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Proyek</label>
                    <select
                      required
                      value={assignProject}
                      onChange={(e) => setAssignProject(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold cursor-pointer"
                    >
                      {availableProjects.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Gaji Pokok (IDR)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={assignBasicSalary}
                      onChange={(e) => setAssignBasicSalary(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase text-slate-500 mb-1">Rate Lembur / Jam (IDR)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={assignOvertimeRate}
                      onChange={(e) => setAssignOvertimeRate(e.target.value)}
                      className="w-full bg-white border border-slate-200 p-2 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  resetAssignForm();
                  setShowAssignForm(false);
                }}
                className="px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!selectedEmployee}
                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors font-bold"
              >
                Simpan Gaji
              </button>
            </div>

            {unassignedEmployees.length === 0 && !selectedEmployee && (
              <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-1">
                <AlertCircle className="w-3 h-3" />
                Tambah karyawan baru dulu lewat menu Database Karyawan.
              </p>
            )}
          </form>
        )}

        {/* Master Data Table */}
        <div className="overflow-x-auto border border-slate-100 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Karyawan (ID)</th>
                <th className="py-3 px-4">Role & Proyek</th>
                <th className="py-3 px-4 text-right">Gaji Pokok</th>
                <th className="py-3 px-4 text-right">Rate Lembur / Jam</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium divide-y divide-slate-100">
              {filteredList.map((m) => {
                const isEditing = editingId === m.id;

                return (
                  <tr key={m.id} className={cn("hover:bg-slate-50/50 transition-colors", isEditing && "bg-blue-50/20")}>
                    <td className="py-3 px-4">
                      {/* Nama & NIK ditarik langsung dari Database Karyawan (join by id) */}
                      <div className="font-bold text-slate-800">{m.name}</div>
                      <span className="text-[9px] font-mono font-semibold text-slate-400">
                        {m.id}{m.nik ? ` · ${m.nik}` : ""}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="space-y-1">
                          <select
                            value={editForm.role}
                            onChange={(e) => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                            className="bg-white border border-slate-200 text-xs p-1 rounded font-bold focus:outline-none"
                          >
                            <option value="" disabled>Pilih Role</option>
                            {availableRoles.map(r => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                          <select
                            value={editForm.project}
                            onChange={(e) => setEditForm(prev => ({ ...prev, project: e.target.value }))}
                            className="bg-white border border-slate-200 text-[10px] p-1 rounded font-semibold focus:outline-none block w-full mt-1"
                          >
                            <option value="" disabled>Pilih Proyek</option>
                            {availableProjects.map(p => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <span className="text-slate-700 block font-semibold">{m.role}</span>
                          <span className="text-[10px] text-slate-400 block font-bold uppercase">{m.project}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm.basicSalary}
                          onChange={(e) => setEditForm(prev => ({ ...prev, basicSalary: parseInt(e.target.value) || 0 }))}
                          className="w-24 bg-white border border-slate-200 text-right p-1 rounded font-bold text-xs"
                        />
                      ) : (
                        <span className="font-bold text-slate-800 font-mono">{formatIDR(m.basicSalary || 0)}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-blue-600">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm.overtimeRate}
                          onChange={(e) => setEditForm(prev => ({ ...prev, overtimeRate: parseInt(e.target.value) || 0 }))}
                          className="w-24 bg-white border border-slate-200 text-right p-1 rounded font-bold text-xs text-blue-600"
                        />
                      ) : (
                        <span>{formatIDR(m.overtimeRate || 0)}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isEditing ? (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => handleSaveEdit(m.id)}
                            className="p-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded transition-colors"
                            title="Simpan Perubahan"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="Batal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => handleStartEdit(m)}
                            className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors"
                            title="Edit Data Keuangan"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(m.id, m.name)}
                            className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors"
                            title="Hapus Data Gaji (bukan hapus karyawan)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-slate-400 text-xs">
                    Belum ada data payroll. Klik "Atur Gaji" untuk menambahkan dari Database Karyawan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
          <span>Menampilkan {filteredList.length} dari {manpowerList.length} karyawan</span>
          <span>Database Terkoneksi</span>
        </div>
      </Card>
    </div>
  );
}