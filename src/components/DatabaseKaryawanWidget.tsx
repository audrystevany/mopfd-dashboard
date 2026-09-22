import React, { useState } from "react";
import { Plus, Search, Edit2, Trash2, X, Eye, ShieldAlert, HeartPulse } from "lucide-react";
import { Card, CardTitle } from "./Card";
import { CurrencyInput } from './CurrencyInput';
import { useAppContext } from "../store";
import { cn } from "../lib/utils";
import { api } from "../lib/api";
import { Role, Employee, Manpower, WarningLetter, ProjectPlacementEntry, RoleHistoryEntry, FitToWorkEntry } from "../types";
import { FIT_TO_WORK_ITEM_LABELS } from "./FittoWorkWidget";

interface DatabaseKaryawanWidgetProps {
  role?: Role;
}

export default function DatabaseKaryawanWidget({
  role = "HR & Payroll Mgr",
}: DatabaseKaryawanWidgetProps) {
  // Sebelumnya pakai useState lokal -> sekarang ambil dari AppContext supaya
  // data yang ditambah di sini otomatis kelihatan juga di BaseDataManpowerWidget
  // (dan di widget lain mana pun yang baca employees/manpowerList).
  // warningLetters ditarik juga supaya status SP/Blacklist bisa ditampilkan
  // langsung di sini (data konek, bukan diketik ulang manual). projectHistory &
  // roleHistory = riwayat penempatan proyek & jabatan resmi (dicatat otomatis
  // tiap kali karyawan pindah proyek/jabatan di Basis Data Payroll).
  // fitToWorkRecords = hasil checklist Fit to Work terakhir per karyawan.
  const { employees, setEmployees, setManpowerList, manpowerList, warningLetters, setWarningLetters, projectHistory, setProjectHistory, roleHistory, setRoleHistory, fitToWorkRecords, setFitToWorkRecords, salaryHistory, setSalaryHistory, rateHistory, setRateHistory, insuranceList, setInsuranceList, attendanceHistory, setAttendanceHistory, setEmployeeDetailTarget } = useAppContext();

  // PENTING: pakai getFullYear/getMonth/getDate (waktu LOKAL), BUKAN
  // toISOString() (konversi ke UTC dulu) - toISOString() bisa ngasih tanggal
  // "kemarin" kalau dipanggil malem hari WIB (UTC+7).
  const toTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  // null = mode Tambah (bikin baru), diisi id = mode Edit (ubah yang udah ada)
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);

  // State form - CUMA data pribadi & kontak. Jabatan/Proyek/Gaji diisi belakangan
  // di Basis Data Payroll (Kelola Base Data) lewat form "Assign Gaji", supaya
  // orangnya sama (connect by ID/nama), tapi datanya kesimpen terpisah.
  // Yang WAJIB cuma NIK, Nama, No. HP, & Tanggal Lahir - sisanya opsional.
  const [form, setForm] = useState({
    nik: "",
    fullName: "",
    birthDate: "",
    phone: "",
    email: "",
    address: "",
    emergencyContactPhone: "",
    employeeType: "" as "" | "Harian" | "Bulanan",
    basicSalary: "",
    dailyRate: "",
    standbyRate: "",
    overtimeRate: "",
    allowance: "",
  });

  // Form nambah periode gaji/rate baru - "Sampai" WAJIB diisi, nggak ada lagi
  // "kosong = berlaku terus".
  const [showAddPeriode, setShowAddPeriode] = useState(false);
  // project: "" = Default, terisi = periode KHUSUS project itu. Karyawan yang
  // ditempatkan di >1 project boleh punya periode di tanggal yang sama asal
  // project-nya beda (Project A & Project B nggak saling tabrakan).
  const [periodeForm, setPeriodeForm] = useState({
    project: "", effectiveFrom: "", effectiveTo: "", basicSalary: "", dailyRate: "", standbyRate: "", overtimeRate: "", allowance: "",
  });
  // Edit inline "Sampai" punya periode yang udah ada (baris mana yang lagi diedit)
  const [editingPeriodeId, setEditingPeriodeId] = useState<string | null>(null);
  const [editPeriodeForm, setEditPeriodeForm] = useState({
    project: "", effectiveFrom: "", effectiveTo: "", basicSalary: "", dailyRate: "", standbyRate: "", overtimeRate: "", allowance: "",
  });

  const resetForm = () => {
    setForm({
      nik: "",
      fullName: "",
      birthDate: "",
      phone: "",
      email: "",
      address: "",
      emergencyContactPhone: "",
      employeeType: "",
      basicSalary: "",
      dailyRate: "",
      standbyRate: "",
      overtimeRate: "",
      allowance: "",
    });
    setShowAddPeriode(false);
    setPeriodeForm({ project: "", effectiveFrom: "", effectiveTo: "", basicSalary: "", dailyRate: "", standbyRate: "", overtimeRate: "", allowance: "" });
    setEditingPeriodeId(null);
  };

  // Buka form dalam mode EDIT - isi semua field dari data karyawan yang udah ada
  const handleStartEdit = (emp: Employee) => {
    setEditingEmployeeId(emp.id);
    setForm({
      nik: emp.nik,
      fullName: emp.fullName,
      birthDate: emp.birthDate,
      phone: emp.phone,
      email: emp.email || "",
      address: emp.address || "",
      emergencyContactPhone: emp.emergencyContactPhone || "",
      employeeType: emp.employeeType || "",
      basicSalary: emp.basicSalary ? String(emp.basicSalary) : "",
      dailyRate: emp.dailyRate ? String(emp.dailyRate) : "",
      standbyRate: emp.standbyRate ? String(emp.standbyRate) : "",
      overtimeRate: emp.overtimeRate ? String(emp.overtimeRate) : "",
      allowance: emp.allowance ? String(emp.allowance) : "",
    });
    setShowAddPeriode(false);
    setEditingPeriodeId(null);
    setShowForm(true);
  };

  const handleSubmit = () => {
    if (!form.nik || !form.fullName || !form.phone || !form.birthDate) {
      alert("Lengkapi Nama, NIK, No. HP, dan Tanggal Lahir terlebih dahulu (wajib diisi).");
      return;
    }

    const payrollFields = {
      employeeType: form.employeeType || undefined,
      basicSalary: form.basicSalary ? parseInt(form.basicSalary) : undefined,
      dailyRate: form.dailyRate ? parseInt(form.dailyRate) : undefined,
      standbyRate: form.standbyRate ? parseInt(form.standbyRate) : undefined,
      overtimeRate: form.overtimeRate ? parseInt(form.overtimeRate) : undefined,
      allowance: form.allowance ? parseInt(form.allowance) : undefined,
    };

    // ===== MODE EDIT: update karyawan yang udah ada =====
    if (editingEmployeeId) {
      const updated: Partial<Employee> = {
        nik: form.nik,
        fullName: form.fullName,
        birthDate: form.birthDate,
        phone: form.phone,
        email: form.email,
        address: form.address,
        emergencyContactPhone: form.emergencyContactPhone,
        ...payrollFields,
      };
      setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, ...updated } : e)));
      // Rate juga dipakai sebagai "cache tampilan" di Manpower (Basis Data Payroll) -
      // sinkronkan biar nggak ketinggalan begitu master-nya diedit.
      setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, ...payrollFields } : m)));

      api.put(`/api/employees/${editingEmployeeId}`, {
        nik: updated.nik,
        fullName: updated.fullName,
        birthDate: updated.birthDate,
        phone: updated.phone,
        email: updated.email || null,
        address: updated.address || null,
        emergencyContactPhone: updated.emergencyContactPhone || null,
        employeeType: updated.employeeType || null,
        basicSalary: updated.basicSalary ?? null,
        dailyRate: updated.dailyRate ?? null,
        standbyRate: updated.standbyRate ?? null,
        overtimeRate: updated.overtimeRate ?? null,
        allowance: updated.allowance ?? null,
      }).catch((err) => {
        console.error('Gagal update karyawan ke backend:', err);
        alert(`Gagal menyimpan perubahan ke database: ${err.message}\n\nCoba ulangi lagi.`);
      });

      resetForm();
      setEditingEmployeeId(null);
      setShowForm(false);
      return;
    }

    // ===== MODE TAMBAH: bikin karyawan baru =====
    // Kalau Tipe Karyawan & nominal gaji udah diisi, periode "Dari/Sampai"-nya
    // WAJIB diisi juga (sama kayak nambah periode di Riwayat Gaji) - biar dari
    // awal udah jelas gaji ini berlaku sampai kapan, bukan "berlaku terus"
    // tanpa batas.
    const hasGajiInput = form.employeeType === 'Bulanan'
      ? !!form.basicSalary
      : form.employeeType === 'Harian'
        ? !!(form.dailyRate || form.standbyRate || form.overtimeRate || form.allowance)
        : false;
    if (hasGajiInput) {
      if (!periodeForm.effectiveFrom || !periodeForm.effectiveTo) {
        alert('Isi periode "Dari" dan "Sampai" buat gaji/rate ini dulu.');
        return;
      }
      if (periodeForm.effectiveTo < periodeForm.effectiveFrom) {
        alert('Tanggal Sampai nggak boleh sebelum Dari.');
        return;
      }
    }

    // ID di-generate dari angka TERTINGGI yang beneran ada di daftar, bukan dari
    // jumlah baris (employees.length). Pakai length rawan tabrakan - misal ada
    // yang kehapus atau data dari backend nggak pas sama urutan render, ID baru
    // bisa "nabrak" ID yang udah kepakai di database (unique constraint error).
    const maxNum = employees.reduce((max, e) => {
      const match = e.id.match(/^EMP-(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    const nextId = `EMP-${String(maxNum + 1).padStart(3, "0")}`;

    const newEmployee: Employee = {
      id: nextId,
      nik: form.nik,
      fullName: form.fullName,
      birthDate: form.birthDate,
      phone: form.phone,
      email: form.email,
      address: form.address,
      emergencyContactPhone: form.emergencyContactPhone,
      ...payrollFields,
    };

    // Cukup simpan data pribadi + master rate payroll di sini. Jabatan/Proyek
    // TIDAK dibuat di sini lagi - itu diisi terpisah di Basis Data Payroll
    // ("Kelola Base Data" -> "Assign Gaji"), supaya alurnya jelas: identitas
    // & rate gaji di sini, penempatan proyek baru diisi belakangan, tapi
    // tetap terhubung ke orang yang sama lewat ID yang sama. Rate GAJI
    // (Gaji Harian/Standby/Overtime/Allowance) HANYA bisa diedit dari sini -
    // nggak bisa lagi diubah dari Atur Gaji maupun dari Project manapun.
    // Update tampilan LANGSUNG (biar responsif, nggak nunggu network), lalu
    // kirim ke backend supaya beneran kesimpen ke database - kalau nggak,
    // data ini bakal ilang lagi begitu halaman di-refresh.
    // Ambil dulu nilai periode SEBELUM resetForm() (yang bakal ngosongin
    // periodeForm balik ke default).
    const genesisFrom = periodeForm.effectiveFrom;
    const genesisTo = periodeForm.effectiveTo || null;
    const genesisIsActive = genesisTo ? genesisTo >= toTodayStr() : true;
    setEmployees((prev) => [newEmployee, ...prev]);
    resetForm();
    setShowForm(false);

    // Karyawan Bulanan baru dengan Gaji Pokok -> langsung catat sebagai entri
    // pertama di Riwayat Gaji juga, biar histori-nya lengkap dari awal -
    // periode "Dari/Sampai"-nya sesuai yang diisi admin di form Tambah.
    if (newEmployee.employeeType === 'Bulanan' && newEmployee.basicSalary) {
      const genesisSalId = `SAL-${newEmployee.id}-${Date.now()}`;
      setSalaryHistory((prev) => [
        {
          id: genesisSalId,
          manpowerId: newEmployee.id,
          amount: newEmployee.basicSalary!,
          standbyRate: newEmployee.standbyRate || 0,
          overtimeRate: newEmployee.overtimeRate || 0,
          allowance: newEmployee.allowance || 0,
          effectiveFrom: genesisFrom,
          effectiveTo: genesisTo,
          isActive: genesisIsActive,
          reason: 'Gaji awal saat karyawan didaftarkan',
          changedBy: role,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      api.post('/api/salary-history', {
        entryId: genesisSalId,
        employeeId: newEmployee.id,
        amount: newEmployee.basicSalary,
        standbyRate: newEmployee.standbyRate || 0,
        overtimeRate: newEmployee.overtimeRate || 0,
        allowance: newEmployee.allowance || 0,
        effectiveFrom: genesisFrom,
        effectiveTo: genesisTo,
        isActive: genesisIsActive,
        reason: 'Gaji awal saat karyawan didaftarkan',
        changedBy: role,
        changedAt: new Date().toISOString(),
      }).catch((err) => console.error('Gagal simpan Riwayat Gaji genesis:', err));
    }

    // Karyawan Harian baru dengan rate -> langsung catat sebagai bundel pertama
    // di Riwayat Rate juga, biar histori-nya lengkap dari awal - periode
    // "Dari/Sampai"-nya sesuai yang diisi admin di form Tambah.
    if (newEmployee.employeeType === 'Harian' && (newEmployee.dailyRate || newEmployee.standbyRate || newEmployee.overtimeRate || newEmployee.allowance)) {
      const genesisRateId = `RATE-${newEmployee.id}-${Date.now()}`;
      setRateHistory((prev) => [
        {
          id: genesisRateId,
          manpowerId: newEmployee.id,
          dailyRate: newEmployee.dailyRate || 0,
          standbyRate: newEmployee.standbyRate || 0,
          overtimeRate: newEmployee.overtimeRate || 0,
          allowance: newEmployee.allowance || 0,
          effectiveFrom: genesisFrom,
          effectiveTo: genesisTo,
          isActive: genesisIsActive,
          changedBy: role,
          changedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      api.post('/api/rate-history', {
        entryId: genesisRateId,
        employeeId: newEmployee.id,
        dailyRate: newEmployee.dailyRate || 0,
        standbyRate: newEmployee.standbyRate || 0,
        overtimeRate: newEmployee.overtimeRate || 0,
        allowance: newEmployee.allowance || 0,
        effectiveFrom: genesisFrom,
        effectiveTo: genesisTo,
        isActive: genesisIsActive,
        changedBy: role,
        changedAt: new Date().toISOString(),
      }).catch((err) => console.error('Gagal simpan Riwayat Rate genesis:', err));
    }

    api.post('/api/employees', {
      employeeId: newEmployee.id,
      nik: newEmployee.nik,
      fullName: newEmployee.fullName,
      birthDate: newEmployee.birthDate,
      phone: newEmployee.phone,
      email: newEmployee.email || null,
      address: newEmployee.address || null,
      emergencyContactPhone: newEmployee.emergencyContactPhone || null,
      employeeType: newEmployee.employeeType || null,
      basicSalary: newEmployee.basicSalary ?? null,
      dailyRate: newEmployee.dailyRate ?? null,
      standbyRate: newEmployee.standbyRate ?? null,
      overtimeRate: newEmployee.overtimeRate ?? null,
      allowance: newEmployee.allowance ?? null,
    }).catch((err) => {
      console.error('Gagal simpan karyawan baru ke backend:', err);
      // Rollback tampilan supaya nggak keliatan "berhasil" padahal nggak kesimpen
      setEmployees((prev) => prev.filter((e) => e.id !== newEmployee.id));
      alert(`Gagal menyimpan ke database: ${err.message}\n\nData TIDAK tersimpan. Coba periksa NIK/ID tidak duplikat, lalu ulangi.`);
    });
  };

  // Daftar periode (Riwayat Gaji buat Bulanan / Riwayat Rate buat Harian)
  // punya SATU karyawan, diurutin dari yang paling baru.
  const getPeriodeList = (employeeId: string, type: "" | "Harian" | "Bulanan") => {
    if (type === "Bulanan") {
      return [...salaryHistory].filter((s) => s.manpowerId === employeeId).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    }
    if (type === "Harian") {
      return [...rateHistory].filter((r) => r.manpowerId === employeeId).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    }
    return [];
  };

  // Project yang pernah/sedang ditempati karyawan ini (dari Riwayat Penempatan)
  // + project yang udah kepakai di periode gaji/rate-nya - buat dropdown Project.
  const getEmployeeProjects = (employeeId: string, type: "" | "Harian" | "Bulanan") => {
    const fromPlacement = projectHistory.filter((p) => p.manpowerId === employeeId).map((p) => p.project);
    const fromPeriode = getPeriodeList(employeeId, type).map((p: any) => p.project).filter(Boolean);
    return Array.from(new Set([...fromPlacement, ...fromPeriode])).filter(Boolean).sort() as string[];
  };

  // Tambah satu baris periode gaji/rate. Dari & Sampai WAJIB diisi keduanya -
  // dipakai buat isi histori lama, koreksi data, atau kenaikan gaji yang mulai
  // berlaku di tanggal tertentu. Kalau nanti mau lanjutin ke periode berikutnya
  // yang belum ditentukan sampai kapan, tinggal edit "Sampai" baris ini nanti.
  const handleAddPeriode = () => {
    if (!editingEmployeeId) return;
    const emp = employees.find((e) => e.id === editingEmployeeId);
    if (!emp?.employeeType) {
      alert('Pilih Tipe Karyawan dulu.');
      return;
    }
    if (!periodeForm.effectiveFrom || !periodeForm.effectiveTo) {
      alert('Isi tanggal Dari dan Sampai.');
      return;
    }
    if (periodeForm.effectiveTo < periodeForm.effectiveFrom) {
      alert('Tanggal Sampai nggak boleh sebelum Dari.');
      return;
    }
    const existing = getPeriodeList(editingEmployeeId, emp.employeeType);
    // Overlap dicek HANYA sesama periode di project yang SAMA (Default sama
    // Default, Project A sama Project A). Periode Project A boleh tumpang
    // tindih tanggal sama Project B - karyawan memang bisa di 2 project
    // sekaligus dengan gaji beda.
    const newProject = periodeForm.project || null;
    const overlap = existing.filter((p: any) => (p.project || null) === newProject).find((p) => periodeForm.effectiveFrom <= (p.effectiveTo || '9999-12-31') && periodeForm.effectiveTo >= p.effectiveFrom);
    if (overlap) {
      alert(`Tabrakan sama periode ${overlap.effectiveFrom} - ${overlap.effectiveTo || 'sekarang'} di ${newProject || 'Default'}. Ganti dulu tanggalnya, atau edit Sampai periode itu.`);
      return;
    }
    const isActive = periodeForm.effectiveTo >= toTodayStr();
    const project = newProject || undefined;
    const reason = project ? `Rate khusus proyek ${project}` : undefined;
    // Rate MASTER employee cuma ikut periode DEFAULT yang aktif - periode
    // khusus project nggak boleh nimpa rate default.
    const syncMaster = isActive && !project;

    if (emp.employeeType === 'Bulanan') {
      if (!periodeForm.basicSalary) {
        alert('Isi nominal Gaji Pokok.');
        return;
      }
      const newId = `SAL-${editingEmployeeId}-${Date.now()}`;
      const salFields = {
        amount: parseInt(periodeForm.basicSalary),
        standbyRate: parseInt(periodeForm.standbyRate) || 0,
        overtimeRate: parseInt(periodeForm.overtimeRate) || 0,
        allowance: parseInt(periodeForm.allowance) || 0,
      };
      setSalaryHistory((prev) => [{
        id: newId, manpowerId: editingEmployeeId, ...salFields, project, reason,
        effectiveFrom: periodeForm.effectiveFrom, effectiveTo: periodeForm.effectiveTo, isActive,
        changedBy: role, changedAt: new Date().toISOString(),
      }, ...prev]);
      if (syncMaster) {
        setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance } : e)));
        setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance } : m)));
        setForm((f) => ({ ...f, basicSalary: String(salFields.amount), standbyRate: String(salFields.standbyRate), overtimeRate: String(salFields.overtimeRate), allowance: String(salFields.allowance) }));
        api.put(`/api/employees/${editingEmployeeId}`, { basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance }).catch((err) => console.error('Gagal sync gaji ke master:', err));
      }
      api.post('/api/salary-history', {
        entryId: newId, employeeId: editingEmployeeId, ...salFields, project, reason,
        effectiveFrom: periodeForm.effectiveFrom, effectiveTo: periodeForm.effectiveTo, isActive,
        changedBy: role, changedAt: new Date().toISOString(),
      }).catch((err) => {
        console.error('Gagal simpan periode gaji:', err);
        setSalaryHistory((prev) => prev.filter((s) => s.id !== newId));
        alert(`GAGAL menyimpan ke database: ${err.message}`);
      });
    } else {
      const rates = {
        dailyRate: parseInt(periodeForm.dailyRate) || 0,
        standbyRate: parseInt(periodeForm.standbyRate) || 0,
        overtimeRate: parseInt(periodeForm.overtimeRate) || 0,
        allowance: parseInt(periodeForm.allowance) || 0,
      };
      const newId = `RATE-${editingEmployeeId}-${Date.now()}`;
      setRateHistory((prev) => [{
        id: newId, manpowerId: editingEmployeeId, ...rates, project,
        effectiveFrom: periodeForm.effectiveFrom, effectiveTo: periodeForm.effectiveTo, isActive,
        changedBy: role, changedAt: new Date().toISOString(),
      }, ...prev]);
      if (syncMaster) {
        setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, ...rates } : e)));
        setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, ...rates } : m)));
        setForm((f) => ({ ...f, dailyRate: String(rates.dailyRate), standbyRate: String(rates.standbyRate), overtimeRate: String(rates.overtimeRate), allowance: String(rates.allowance) }));
        api.put(`/api/employees/${editingEmployeeId}`, rates).catch((err) => console.error('Gagal sync rate ke master:', err));
      }
      api.post('/api/rate-history', {
        entryId: newId, employeeId: editingEmployeeId, ...rates, project,
        effectiveFrom: periodeForm.effectiveFrom, effectiveTo: periodeForm.effectiveTo, isActive,
        changedBy: role, changedAt: new Date().toISOString(),
      }).catch((err) => {
        console.error('Gagal simpan periode rate:', err);
        setRateHistory((prev) => prev.filter((r) => r.id !== newId));
        alert(`GAGAL menyimpan ke database: ${err.message}`);
      });
    }

    setPeriodeForm({ project: "", effectiveFrom: "", effectiveTo: "", basicSalary: "", dailyRate: "", standbyRate: "", overtimeRate: "", allowance: "" });
    setShowAddPeriode(false);
  };

  // Buka mode edit buat SATU baris periode yang udah ada - isi form edit
  // dari nilai baris itu.
  const startEditPeriode = (p: any, type: "Harian" | "Bulanan") => {
    setEditingPeriodeId(p.id);
    setEditPeriodeForm({
      project: p.project || "",
      effectiveFrom: p.effectiveFrom,
      effectiveTo: p.effectiveTo || "",
      basicSalary: type === 'Bulanan' ? String(p.amount) : "",
      dailyRate: type === 'Harian' ? String(p.dailyRate) : "",
      standbyRate: String(p.standbyRate || 0),
      overtimeRate: String(p.overtimeRate || 0),
      allowance: String(p.allowance || 0),
    });
  };

  // Simpan perubahan SATU baris periode (tanggal & nominal, semua bisa diubah).
  const handleSavePeriode = (entryId: string, type: "Harian" | "Bulanan") => {
    if (!editPeriodeForm.effectiveFrom || !editPeriodeForm.effectiveTo) {
      alert('Isi tanggal Dari dan Sampai.');
      return;
    }
    if (editPeriodeForm.effectiveTo < editPeriodeForm.effectiveFrom) {
      alert('Tanggal Sampai nggak boleh sebelum Dari.');
      return;
    }
    const list = getPeriodeList(editingEmployeeId!, type);
    const editingEntry = list.find((p) => p.id === entryId);
    // Overlap & sync-ke-master HARUS dibatasi ke project yang SAMA dengan
    // baris yang sedang diedit - kalau nggak, edit periode project-specific
    // bisa salah nganggep tabrakan sama periode Default (padahal independen),
    // dan yang lebih parah bisa nyalin rate KHUSUS project ke rate MASTER
    // employee (merusak default-nya).
    // Project boleh diganti waktu edit - overlap dicek ke project TUJUAN.
    const editProject = editPeriodeForm.project || null;
    const overlap = list.filter((p: any) => (p.project || null) === editProject).find((p) => p.id !== entryId && editPeriodeForm.effectiveFrom <= (p.effectiveTo || '9999-12-31') && editPeriodeForm.effectiveTo >= p.effectiveFrom);
    if (overlap) {
      alert(`Tabrakan sama periode ${overlap.effectiveFrom} - ${overlap.effectiveTo || 'sekarang'} di ${editProject || 'Default'}.`);
      return;
    }
    const isActive = editPeriodeForm.effectiveTo >= toTodayStr();

    if (type === 'Bulanan') {
      if (!editPeriodeForm.basicSalary) {
        alert('Isi nominal Gaji Pokok.');
        return;
      }
      const salFields = {
        amount: parseInt(editPeriodeForm.basicSalary),
        standbyRate: parseInt(editPeriodeForm.standbyRate) || 0,
        overtimeRate: parseInt(editPeriodeForm.overtimeRate) || 0,
        allowance: parseInt(editPeriodeForm.allowance) || 0,
      };
      const patch = { ...salFields, project: editProject, effectiveFrom: editPeriodeForm.effectiveFrom, effectiveTo: editPeriodeForm.effectiveTo, isActive };
      setSalaryHistory((prev) => prev.map((s) => (s.id === entryId ? { ...s, ...patch } : s)));
      api.put(`/api/salary-history/${entryId}`, patch).catch((err) => console.error('Gagal update periode gaji:', err));
      if (isActive && !editProject) {
        setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance } : e)));
        setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance } : m)));
        setForm((f) => ({ ...f, basicSalary: String(salFields.amount), standbyRate: String(salFields.standbyRate), overtimeRate: String(salFields.overtimeRate), allowance: String(salFields.allowance) }));
        api.put(`/api/employees/${editingEmployeeId}`, { basicSalary: salFields.amount, standbyRate: salFields.standbyRate, overtimeRate: salFields.overtimeRate, allowance: salFields.allowance }).catch((err) => console.error('Gagal sync gaji ke master:', err));
      }
    } else {
      const rates = {
        dailyRate: parseInt(editPeriodeForm.dailyRate) || 0,
        standbyRate: parseInt(editPeriodeForm.standbyRate) || 0,
        overtimeRate: parseInt(editPeriodeForm.overtimeRate) || 0,
        allowance: parseInt(editPeriodeForm.allowance) || 0,
      };
      const patch = { ...rates, project: editProject, effectiveFrom: editPeriodeForm.effectiveFrom, effectiveTo: editPeriodeForm.effectiveTo, isActive };
      setRateHistory((prev) => prev.map((r) => (r.id === entryId ? { ...r, ...patch } : r)));
      api.put(`/api/rate-history/${entryId}`, patch).catch((err) => console.error('Gagal update periode rate:', err));
      if (isActive && !editProject) {
        setEmployees((prev) => prev.map((e) => (e.id === editingEmployeeId ? { ...e, ...rates } : e)));
        setManpowerList((prev) => prev.map((m) => (m.id === editingEmployeeId ? { ...m, ...rates } : m)));
        setForm((f) => ({ ...f, dailyRate: String(rates.dailyRate), standbyRate: String(rates.standbyRate), overtimeRate: String(rates.overtimeRate), allowance: String(rates.allowance) }));
        api.put(`/api/employees/${editingEmployeeId}`, rates).catch((err) => console.error('Gagal sync rate ke master:', err));
      }
    }
    setEditingPeriodeId(null);
  };

  // Hapus karyawan SEKALIGUS semua data yang nempel ke ID-nya - Manpower,
  // Riwayat Penempatan Proyek, Riwayat Jabatan, Riwayat Rate, Riwayat Gaji,
  // Surat Peringatan, Fit to Work, BPJS, & absensi tercatat. Kalau salah satu
  // dari ini KELEWAT dihapus (baik cuma di tampilan doang atau di database-nya
  // beneran), baris lama itu bakal "nyangkut" di database - dan begitu ID ini
  // dipakai lagi buat karyawan baru (ID di-generate ulang dari ID yang masih
  // ada), data si karyawan LAMA (nama, gaji, dll) muncul lagi seolah-olah
  // punya karyawan baru itu. Makanya di sini WAJIB dibersihkan semuanya,
  // bukan cuma dari employees & manpowerList.
  const handleDelete = (id: string) => {
    if (!confirm("Hapus data karyawan beserta seluruh data terkait (penempatan, riwayat gaji/rate, SP, absensi, dll)?")) return;

    setEmployees((prev) => prev.filter((e) => e.id !== id));
    setManpowerList((prev) => prev.filter((m) => m.id !== id));
    api.delete(`/api/employees/${id}`).catch((err) => {
      console.error('Gagal hapus karyawan di backend:', err);
      alert(`Gagal menghapus dari database: ${err.message}\n\nData mungkin muncul lagi kalau di-refresh.`);
    });
    api.delete(`/api/manpower/${id}`).catch((err) => console.error('Gagal hapus Manpower di backend:', err));

    const placementsToDelete = projectHistory.filter((p) => p.manpowerId === id);
    setProjectHistory((prev) => prev.filter((p) => p.manpowerId !== id));
    placementsToDelete.forEach((p) => api.delete(`/api/project-placements/${p.id}`).catch((err) => console.error('Gagal hapus Riwayat Penempatan:', err)));

    const rolesToDelete = roleHistory.filter((r) => r.manpowerId === id);
    setRoleHistory((prev) => prev.filter((r) => r.manpowerId !== id));
    rolesToDelete.forEach((r) => api.delete(`/api/role-history/${r.id}`).catch((err) => console.error('Gagal hapus Riwayat Jabatan:', err)));

    const ratesToDelete = rateHistory.filter((r) => r.manpowerId === id);
    setRateHistory((prev) => prev.filter((r) => r.manpowerId !== id));
    ratesToDelete.forEach((r) => api.delete(`/api/rate-history/${r.id}`).catch((err) => console.error('Gagal hapus Riwayat Rate:', err)));

    const salariesToDelete = salaryHistory.filter((s) => s.manpowerId === id);
    setSalaryHistory((prev) => prev.filter((s) => s.manpowerId !== id));
    salariesToDelete.forEach((s) => api.delete(`/api/salary-history/${s.id}`).catch((err) => console.error('Gagal hapus Riwayat Gaji:', err)));

    const lettersToDelete = warningLetters.filter((w) => w.manpowerId === id);
    setWarningLetters((prev) => prev.filter((w) => w.manpowerId !== id));
    lettersToDelete.forEach((w) => api.delete(`/api/warning-letters/${w.id}`).catch((err) => console.error('Gagal hapus Surat Peringatan:', err)));

    const fitToWorkToDelete = fitToWorkRecords.filter((f) => f.manpowerId === id);
    setFitToWorkRecords((prev) => prev.filter((f) => f.manpowerId !== id));
    fitToWorkToDelete.forEach((f) => api.delete(`/api/fit-to-work/${f.id}`).catch((err) => console.error('Gagal hapus Fit to Work:', err)));

    if (insuranceList.some((i) => i.manpowerId === id)) {
      setInsuranceList((prev) => prev.filter((i) => i.manpowerId !== id));
      api.delete(`/api/insurance/${id}`).catch((err) => console.error('Gagal hapus data BPJS:', err));
    }

    // Absensi tercatat per tanggal & proyek - satu karyawan bisa punya banyak
    // baris (beda tanggal, atau beda proyek di tanggal yang sama).
    const attendanceToDelete: { date: string; project: string }[] = [];
    attendanceHistory.forEach((day) => {
      day.records.forEach((r) => { if (r.id === id) attendanceToDelete.push({ date: day.date, project: r.project }); });
    });
    setAttendanceHistory((prev) => prev.map((day) => ({ ...day, records: day.records.filter((r) => r.id !== id) })));
    attendanceToDelete.forEach(({ date, project }) => api.delete(`/api/attendance/${date}/${id}/${encodeURIComponent(project)}`).catch((err) => console.error('Gagal hapus absensi:', err)));
  };

  const filtered = employees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(search.toLowerCase()) ||
      e.nik.includes(search)
  );

  // ------------------------------------------------------------------
  // Panel Detail Karyawan (SP/Blacklist + riwayat proyek), semua ditarik
  // otomatis dari data yang sudah ada -- tidak ada input manual baru.
  // ------------------------------------------------------------------
  // Klik nama/ikon detail buka modal detail karyawan global (lewat context, dirender di App.tsx)

  // Surat Peringatan/Blacklist ke-relasi ke Employee. Data lama (seed) kadang
  // ID-nya beda skema (EMP-xxx vs MP-xxx), jadi cocokkan juga lewat nama
  // sebagai fallback supaya tetap konek walau ID tidak persis sama.
  const matchesEmployee = (letter: WarningLetter, emp: Employee) =>
    letter.manpowerId === emp.id ||
    letter.manpowerName.trim().toLowerCase() === emp.fullName.trim().toLowerCase();

  const SP_SEVERITY: Record<string, number> = { "SP 1": 1, "SP 2": 2, "SP 3": 3, "Blacklist": 4 };

  // Status disiplin AKTIF tertinggi milik karyawan ini (Blacklist > SP3 > SP2 > SP1), atau null kalau bersih
  const getActiveStatus = (emp: Employee): WarningLetter | null => {
    const active = warningLetters.filter((l) => l.status === "Aktif" && matchesEmployee(l, emp));
    if (active.length === 0) return null;
    return [...active].sort((a, b) => (SP_SEVERITY[b.type] ?? 0) - (SP_SEVERITY[a.type] ?? 0))[0];
  };

  // Seluruh riwayat SP/Blacklist karyawan ini (aktif maupun sudah selesai/batal), terbaru duluan
  const getWarningHistory = (emp: Employee): WarningLetter[] =>
    warningLetters
      .filter((l) => matchesEmployee(l, emp))
      .sort((a, b) => b.dateIssued.localeCompare(a.dateIssued));

  // Riwayat penempatan proyek RESMI (tercatat otomatis tiap kali karyawan pindah
  // proyek di Basis Data Payroll) - terbaru duluan.
  const getPlacementHistory = (emp: Employee): ProjectPlacementEntry[] =>
    projectHistory
      .filter((p) => p.manpowerId === emp.id)
      .sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  const getActivePlacement = (emp: Employee): ProjectPlacementEntry | null =>
    projectHistory.find((p) => p.manpowerId === emp.id && p.isActive) || null;

  // Tanggal terakhir kerja di proyek SEBELUMNYA (penempatan terakhir yang sudah ditutup)
  const getLastPreviousWorkDate = (emp: Employee): { project: string; dateEnd: string } | null => {
    const closed = getPlacementHistory(emp).filter((p) => !p.isActive && p.dateEnd);
    if (closed.length === 0) return null;
    const latest = closed[0];
    return { project: latest.project, dateEnd: latest.dateEnd as string };
  };

  // Riwayat jabatan RESMI (tercatat otomatis tiap kali jabatan karyawan diubah di
  // Basis Data Payroll) - terbaru duluan.
  const getRoleHistory = (emp: Employee): RoleHistoryEntry[] =>
    roleHistory
      .filter((r) => r.manpowerId === emp.id)
      .sort((a, b) => b.dateStart.localeCompare(a.dateStart));

  const getActiveRole = (emp: Employee): RoleHistoryEntry | null =>
    roleHistory.find((r) => r.manpowerId === emp.id && r.isActive) || null;

  // Fit to Work dicatat pakai ID dari manpowerList (Basis Data Payroll), yang kadang
  // beda skema dari ID Employee (data lama). Cocokkan dulu ke manpowerList (by id atau
  // nama), baru cari hasil checklist terbarunya.
  const resolveManpowerId = (emp: Employee): string | null => {
    const direct = manpowerList.find((m) => m.id === emp.id);
    if (direct) return direct.id;
    const byName = manpowerList.find((m) => m.name.trim().toLowerCase() === emp.fullName.trim().toLowerCase());
    return byName ? byName.id : null;
  };

  const getLatestFitToWork = (emp: Employee): FitToWorkEntry | null => {
    const mpId = resolveManpowerId(emp);
    if (!mpId) return null;
    const records = fitToWorkRecords.filter((r) => r.manpowerId === mpId).sort((a, b) => b.date.localeCompare(a.date));
    return records[0] || null;
  };

  const statusBadgeClass = (type: string) =>
    cn(
      "text-[10px] px-2 py-0.5 rounded font-bold uppercase",
      type === "SP 1" && "bg-amber-100 text-amber-700 border border-amber-200",
      type === "SP 2" && "bg-orange-100 text-orange-700 border border-orange-200",
      type === "SP 3" && "bg-rose-100 text-rose-700 border border-rose-200",
      type === "Blacklist" && "bg-slate-900 text-white border border-slate-900"
    );

  // Warna 1 baris PENUH di tabel utama, ngikutin status SP/Blacklist karyawan itu.
  // Kalau bersih (tidak ada SP aktif), baris tetap putih/default.
  const rowBgClass = (type?: string) =>
    cn(
      type === "SP 1" && "bg-amber-50",
      type === "SP 2" && "bg-orange-50",
      type === "SP 3" && "bg-rose-50",
      type === "Blacklist" && "bg-slate-200"
    );

  return (
    <Card>
      <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <CardTitle className="mb-0">Database Karyawan</CardTitle>
          <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Master Data Terpusat</span>
        </div>
        <button
          onClick={() => { setEditingEmployeeId(null); resetForm(); setPeriodeForm((f) => ({ ...f, effectiveFrom: toTodayStr() })); setShowForm(true); }}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors shadow-sm shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Karyawan
        </button>
      </div>

      <div className="relative w-full sm:max-w-xs mb-4">
        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama / NIK..."
          className="pl-9 pr-4 py-1.5 w-full bg-slate-50 border border-slate-200 text-xs rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-700 font-medium placeholder:text-slate-400"
        />
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4">No KTP</th>
              <th className="py-3 px-4">Nama Lengkap</th>
              <th className="py-3 px-4">Tanggal Lahir</th>
              <th className="py-3 px-4">Nomor HP</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Alamat</th>
              <th className="py-3 px-4">Kontak Darurat</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4 text-center">Fit to Work</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {filtered.map((emp) => {
              const activeStatus = getActiveStatus(emp);
              const ftw = getLatestFitToWork(emp);
              return (
              <tr key={emp.id} className={cn("hover:brightness-95 transition-all", rowBgClass(activeStatus?.type) || "hover:bg-slate-50/50")}>
                <td className="py-3 px-4 font-mono font-bold text-slate-400 text-[10px]">{emp.nik}</td>
                <td className="py-3 px-4 font-bold">
                  <button onClick={() => setEmployeeDetailTarget(emp.id)} className="text-slate-800 hover:text-blue-600 hover:underline transition-colors text-left">
                    {emp.fullName}
                  </button>
                </td>
                <td className="py-3 px-4 text-slate-600">{emp.birthDate}</td>
                <td className="py-3 px-4 text-slate-600">{emp.phone}</td>
                <td className="py-3 px-4 text-slate-600">{emp.email || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-slate-600 max-w-[160px] truncate" title={emp.address}>{emp.address || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-slate-600">{emp.emergencyContactPhone || <span className="text-slate-300">-</span>}</td>
                <td className="py-3 px-4 text-center">
                  {activeStatus ? (
                    <span className={statusBadgeClass(activeStatus.type)}>{activeStatus.type}</span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Bersih
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-center">
                  {!ftw ? (
                    <span className="text-slate-300 font-bold">-</span>
                  ) : ftw.isFit ? (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Fit
                    </span>
                  ) : (
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-rose-50 text-rose-600 border border-rose-100">
                      Tidak Fit
                    </span>
                  )}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center justify-center space-x-1">
                    <button
                      onClick={() => setEmployeeDetailTarget(emp.id)}
                      className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded transition-colors"
                      title="Detail Karyawan"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleStartEdit(emp)}
                      className="p-1 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(emp.id)}
                      className="p-1 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded transition-colors"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-400 text-xs font-medium">
                  Belum ada data karyawan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 font-mono font-medium">
        <span>Menampilkan {filtered.length} dari {employees.length} karyawan</span>
        <span>Database Terkoneksi</span>
      </div>

      {/* MODAL FORM TERPADU (TAMBAH KARYAWAN & FINANSIAL SEKALIGUS) */}
      {showForm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex justify-between items-start gap-4 p-6 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-base text-slate-800">{editingEmployeeId ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}</h2>
                <p className="text-[11px] text-slate-400 mt-1 max-w-md leading-relaxed">
                  {editingEmployeeId
                    ? 'Ubah data pribadi, kontak, & master rate payroll karyawan ini.'
                    : 'Isi data pribadi & kontak karyawan. Jabatan diatur belakangan secara terpisah di Basis Data Payroll.'}
                </p>
              </div>
              <button
                onClick={() => { setShowForm(false); setEditingEmployeeId(null); }}
                className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* SECTION 1: DATA PRIBADI & KONTAK */}
              <div>
                <h3 className="text-[10px] font-bold text-blue-600 uppercase tracking-wider border-b border-slate-100 pb-2 mb-4">
                  1. Informasi Pribadi & Kontak
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor KTP (NIK) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      placeholder="3174xxxxxxxxxxxx"
                      value={form.nik}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          nik: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nama Lengkap <span className="text-rose-500">*</span>
                    </label>
                    <input
                      placeholder="Nama sesuai KTP"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Tanggal Lahir <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={form.birthDate}
                      onChange={(e) =>
                        setForm({ ...form, birthDate: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor Handphone <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="08xxxxxxxxxx"
                      value={form.phone}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          phone: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Email <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="nama@email.com"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Alamat <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <textarea
                      placeholder="Alamat domisili sesuai KTP/tempat tinggal"
                      value={form.address}
                      onChange={(e) =>
                        setForm({ ...form, address: e.target.value })
                      }
                      rows={2}
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700 resize-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Nomor Kontak Darurat <span className="text-slate-400 normal-case font-normal">(opsional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="08xxxxxxxxxx (bukan nomor karyawan sendiri)"
                      value={form.emergencyContactPhone}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          emergencyContactPhone: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700"
                    />
                  </div>
                </div>
              </div>

              {/* Master Rate Payroll. Mode TAMBAH: nilai awal + periode berlakunya
                  (genesis). Mode EDIT: cuma tampilan (ikut Riwayat Gaji yang lagi
                  aktif) - ubah nominal lewat panel Riwayat Gaji di bawah, biar
                  nggak ada 2 salinan angka yang bisa beda sendiri-sendiri. */}
              <div>
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Rate Payroll</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tipe Karyawan</label>
                    <select
                      value={form.employeeType}
                      onChange={(e) => setForm({ ...form, employeeType: e.target.value as "" | "Harian" | "Bulanan" })}
                      className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700 cursor-pointer"
                    >
                      <option value="">Belum ditentukan</option>
                      <option value="Harian">Harian</option>
                      <option value="Bulanan">Bulanan</option>
                    </select>
                  </div>

                  {!editingEmployeeId && (form.employeeType === "Bulanan" || form.employeeType === "Harian") && (
                    <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Dari</label>
                        <input type="date" value={periodeForm.effectiveFrom} onChange={(e) => setPeriodeForm((f) => ({ ...f, effectiveFrom: e.target.value }))} className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Sampai</label>
                        <input type="date" value={periodeForm.effectiveTo} onChange={(e) => setPeriodeForm((f) => ({ ...f, effectiveTo: e.target.value }))} className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" />
                      </div>
                    </div>
                  )}

                  {editingEmployeeId ? (
                    // Mode EDIT: tampilan doang, angkanya ikut baris Aktif di Riwayat
                    // Gaji (atau input terakhir kalau belum ada Riwayat Gaji sama sekali).
                    (() => {
                      const activePeriode: any = getPeriodeList(editingEmployeeId, form.employeeType).find((p: any) => p.isActive);
                      const shown = form.employeeType === "Bulanan"
                        ? [
                            ["Gaji Pokok / Bulan", activePeriode ? activePeriode.amount : form.basicSalary],
                            ["Allowance / Hari", activePeriode ? activePeriode.allowance : form.allowance],
                            ["Rate Standby / Hari", activePeriode ? activePeriode.standbyRate : form.standbyRate],
                            ["Rate Overtime / 0.5 Jam", activePeriode ? activePeriode.overtimeRate : form.overtimeRate],
                          ]
                        : form.employeeType === "Harian"
                        ? [
                            ["Gaji Harian (Full Day)", activePeriode ? activePeriode.dailyRate : form.dailyRate],
                            ["Rate Standby", activePeriode ? activePeriode.standbyRate : form.standbyRate],
                            ["Rate Overtime / 0.5 Jam", activePeriode ? activePeriode.overtimeRate : form.overtimeRate],
                            ["Allowance", activePeriode ? activePeriode.allowance : form.allowance],
                          ]
                        : [];
                      return shown.map(([label, value]) => (
                        <div key={label as string}>
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</label>
                          <div className="w-full mt-1 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-xs font-medium text-slate-600">
                            Rp {Number(value || 0).toLocaleString('id-ID')}
                          </div>
                        </div>
                      ));
                    })()
                  ) : (
                    <>
                      {form.employeeType === "Bulanan" && (
                        <>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Gaji Pokok / Bulan</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.basicSalary} onChange={(v) => setForm({ ...form, basicSalary: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Allowance / Hari</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.allowance} onChange={(v) => setForm({ ...form, allowance: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Standby / Hari</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.standbyRate} onChange={(v) => setForm({ ...form, standbyRate: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Overtime / 0.5 Jam</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.overtimeRate} onChange={(v) => setForm({ ...form, overtimeRate: v })} />
                          </div>
                        </>
                      )}

                      {form.employeeType === "Harian" && (
                        <>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Gaji Harian (Full Day)</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.dailyRate} onChange={(v) => setForm({ ...form, dailyRate: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Standby</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.standbyRate} onChange={(v) => setForm({ ...form, standbyRate: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Rate Overtime / 0.5 Jam</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.overtimeRate} onChange={(v) => setForm({ ...form, overtimeRate: v })} />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Allowance</label>
                            <CurrencyInput placeholder="0" className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium text-slate-700" value={form.allowance} onChange={(v) => setForm({ ...form, allowance: v })} />
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
                {editingEmployeeId && (form.employeeType === "Bulanan" || form.employeeType === "Harian") && (
                  <p className="text-[9px] text-slate-400 mt-1.5">Nilai di atas ikut baris "Aktif" di Riwayat Gaji. Buat ubah, pakai panel Riwayat Gaji di bawah.</p>
                )}
              </div>

              {/* Riwayat Gaji - per periode, dipakai Absensi & rekap Harian/Bulanan
                  supaya nominal lama tetap kepakein sesuai tanggalnya. */}
              {editingEmployeeId && (form.employeeType === "Bulanan" || form.employeeType === "Harian") && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Riwayat Gaji</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setPeriodeForm({
                          project: "", effectiveFrom: "", effectiveTo: "",
                          basicSalary: form.basicSalary, dailyRate: form.dailyRate,
                          standbyRate: form.standbyRate, overtimeRate: form.overtimeRate, allowance: form.allowance,
                        });
                        setShowAddPeriode((s) => !s);
                      }}
                      className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                    >
                      {showAddPeriode ? 'Batal' : '+ Tambah'}
                    </button>
                  </div>

                  {showAddPeriode && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-2 space-y-2">
                      <div>
                        <label className="text-[9px] font-bold text-slate-500 uppercase">Project</label>
                        <select value={periodeForm.project} onChange={(e) => setPeriodeForm((f) => ({ ...f, project: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none">
                          <option value="">Default (semua project)</option>
                          {getEmployeeProjects(editingEmployeeId, form.employeeType).map((pr) => <option key={pr} value={pr}>{pr}</option>)}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9px] font-bold text-slate-500 uppercase">Dari</label>
                          <input type="date" value={periodeForm.effectiveFrom} onChange={(e) => setPeriodeForm((f) => ({ ...f, effectiveFrom: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                        </div>
                        <div>
                          <label className="text-[9px] font-bold text-slate-500 uppercase">Sampai</label>
                          <input type="date" value={periodeForm.effectiveTo} onChange={(e) => setPeriodeForm((f) => ({ ...f, effectiveTo: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                        </div>
                      </div>
                      {form.employeeType === "Bulanan" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <CurrencyInput placeholder="Gaji Pokok" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.basicSalary} onChange={(v) => setPeriodeForm((f) => ({ ...f, basicSalary: v }))} />
                          <CurrencyInput placeholder="Standby" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.standbyRate} onChange={(v) => setPeriodeForm((f) => ({ ...f, standbyRate: v }))} />
                          <CurrencyInput placeholder="Overtime" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.overtimeRate} onChange={(v) => setPeriodeForm((f) => ({ ...f, overtimeRate: v }))} />
                          <CurrencyInput placeholder="Allowance" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.allowance} onChange={(v) => setPeriodeForm((f) => ({ ...f, allowance: v }))} />
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <CurrencyInput placeholder="Gaji Harian" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.dailyRate} onChange={(v) => setPeriodeForm((f) => ({ ...f, dailyRate: v }))} />
                          <CurrencyInput placeholder="Standby" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.standbyRate} onChange={(v) => setPeriodeForm((f) => ({ ...f, standbyRate: v }))} />
                          <CurrencyInput placeholder="Overtime / 0.5 Jam" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.overtimeRate} onChange={(v) => setPeriodeForm((f) => ({ ...f, overtimeRate: v }))} />
                          <CurrencyInput placeholder="Allowance" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none" value={periodeForm.allowance} onChange={(v) => setPeriodeForm((f) => ({ ...f, allowance: v }))} />
                        </div>
                      )}
                      <button type="button" onClick={handleAddPeriode} className="w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold transition-colors">
                        Simpan
                      </button>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-[10px]">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="text-left px-2.5 py-1.5 font-bold text-slate-500 uppercase">Periode</th>
                          <th className="text-left px-2.5 py-1.5 font-bold text-slate-500 uppercase">Project</th>
                          <th className="text-right px-2.5 py-1.5 font-bold text-slate-500 uppercase">Nominal</th>
                          <th className="text-center px-2.5 py-1.5 font-bold text-slate-500 uppercase">Status</th>
                          <th className="px-2 py-1.5"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {getPeriodeList(editingEmployeeId, form.employeeType).length === 0 && (
                          <tr><td colSpan={5} className="text-center px-2.5 py-3 text-slate-400">Belum ada</td></tr>
                        )}
                        {getPeriodeList(editingEmployeeId, form.employeeType).map((p: any) => (
                          editingPeriodeId === p.id ? (
                            <tr key={p.id} className="border-t border-slate-100 bg-blue-50/40">
                              <td colSpan={5} className="p-2.5">
                                <div className="space-y-2">
                                  <div>
                                    <label className="text-[9px] font-bold text-slate-500 uppercase">Project</label>
                                    <select value={editPeriodeForm.project} onChange={(e) => setEditPeriodeForm((f) => ({ ...f, project: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none">
                                      <option value="">Default (semua project)</option>
                                      {getEmployeeProjects(editingEmployeeId, form.employeeType).map((pr) => <option key={pr} value={pr}>{pr}</option>)}
                                    </select>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="text-[9px] font-bold text-slate-500 uppercase">Dari</label>
                                      <input type="date" value={editPeriodeForm.effectiveFrom} onChange={(e) => setEditPeriodeForm((f) => ({ ...f, effectiveFrom: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                                    </div>
                                    <div>
                                      <label className="text-[9px] font-bold text-slate-500 uppercase">Sampai</label>
                                      <input type="date" value={editPeriodeForm.effectiveTo} onChange={(e) => setEditPeriodeForm((f) => ({ ...f, effectiveTo: e.target.value }))} className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                                    </div>
                                  </div>
                                  {form.employeeType === "Bulanan" ? (
                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Gaji Pokok</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.basicSalary} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, basicSalary: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Standby</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.standbyRate} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, standbyRate: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Overtime</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.overtimeRate} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, overtimeRate: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Allowance</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.allowance} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, allowance: v }))} />
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Gaji Harian</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.dailyRate} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, dailyRate: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Standby</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.standbyRate} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, standbyRate: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Overtime / 0.5 Jam</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.overtimeRate} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, overtimeRate: v }))} />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-bold text-slate-500 uppercase">Allowance</label>
                                        <CurrencyInput placeholder="0" className="w-full mt-1 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[10px] focus:ring-2 focus:ring-blue-500 focus:outline-none" value={editPeriodeForm.allowance} onChange={(v) => setEditPeriodeForm((f) => ({ ...f, allowance: v }))} />
                                      </div>
                                    </div>
                                  )}
                                  <div className="flex gap-2">
                                    <button type="button" onClick={() => handleSavePeriode(p.id, form.employeeType as "Harian" | "Bulanan")} className="flex-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold">Simpan</button>
                                    <button type="button" onClick={() => setEditingPeriodeId(null)} className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[10px] font-bold">Batal</button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : (
                            <tr key={p.id} className="border-t border-slate-100">
                              <td className="px-2.5 py-1.5 text-slate-600">{p.effectiveFrom} &rarr; {p.effectiveTo}</td>
                              <td className="px-2.5 py-1.5">
                                <span className={cn("px-1.5 py-0.5 rounded-full text-[9px] font-bold", p.project ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500")}>
                                  {p.project || 'Default'}
                                </span>
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono text-slate-700">
                                {form.employeeType === 'Bulanan'
                                  ? `Rp ${Number(p.amount).toLocaleString('id-ID')}`
                                  : `Rp ${Number(p.dailyRate).toLocaleString('id-ID')}/hr`}
                              </td>
                              <td className="px-2.5 py-1.5 text-center">
                                <span className={cn("px-1.5 py-0.5 rounded-full text-[9px] font-bold", p.isActive ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500")}>
                                  {p.isActive ? 'Aktif' : 'Berakhir'}
                                </span>
                              </td>
                              <td className="px-2 py-1.5 text-center">
                                <button type="button" onClick={() => startEditPeriode(p, form.employeeType as "Harian" | "Bulanan")} className="text-slate-400 hover:text-blue-600">
                                  <Edit2 size={12} />
                                </button>
                              </td>
                            </tr>
                          )
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              
            </div>


            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">
              <button
                onClick={() => { setShowForm(false); setEditingEmployeeId(null); }}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleSubmit}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
              >
                {editingEmployeeId ? 'Simpan Perubahan' : 'Simpan Data Karyawan'}
              </button>
            </div>
          </div>
        </div>
      )}

    </Card>
  );
}