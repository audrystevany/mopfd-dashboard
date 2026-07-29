import React, { useState } from "react";
import { Plus, Search, Edit2, Trash2, X } from "lucide-react";
import { Card, CardTitle } from "./Card";
import { useAppContext } from "../store";
import { Role, Employee, Manpower } from "../types";

interface DatabaseKaryawanWidgetProps {
  role?: Role;
}

export default function DatabaseKaryawanWidget({
  role = "HR & Payroll Mgr",
}: DatabaseKaryawanWidgetProps) {
  // Sebelumnya pakai useState lokal -> sekarang ambil dari AppContext supaya
  // data yang ditambah di sini otomatis kelihatan juga di BaseDataManpowerWidget
  // (dan di widget lain mana pun yang baca employees/manpowerList).
  const { employees, setEmployees, setManpowerList } = useAppContext();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // State form terpadu (Tab 1: Pribadi & Kontak, Tab 2: Pekerjaan & Finansial)
  const [form, setForm] = useState({
    nik: "",
    fullName: "",
    birthDate: "",
    phone: "",
    email: "",
    role: "Teknisi Lapangan",
    project: "Project Site Alpha",
    basicSalary: "",
    overtimeRate: "",
  });

  const resetForm = () => {
    setForm({
      nik: "",
      fullName: "",
      birthDate: "",
      phone: "",
      email: "",
      role: "Teknisi Lapangan",
      project: "Project Site Alpha",
      basicSalary: "",
      overtimeRate: "",
    });
  };

  const handleAdd = async () => {
    if (
      !form.nik ||
      !form.fullName ||
      !form.birthDate ||
      !form.phone ||
      !form.email ||
      !form.role ||
      !form.project ||
      !form.basicSalary ||
      !form.overtimeRate
    ) {
      alert("Lengkapi seluruh data pribadi, pekerjaan, dan finansial.");
      return;
    }

    // Satu ID dipakai bareng untuk record Employee & Manpower supaya
    // gampang di-relasikan (mis. nanti mau join data pribadi + payroll).
    const nextId = `EMP-${String(employees.length + 1).padStart(3, "0")}`;

    const newEmployee: Employee = {
      id: nextId,
      nik: form.nik,
      fullName: form.fullName,
      birthDate: form.birthDate,
      phone: form.phone,
      email: form.email,
      role: form.role,
      project: form.project,
      basicSalary: Number(form.basicSalary),
      overtimeRate: Number(form.overtimeRate),
    };

    const newManpower: Manpower = {
      id: nextId,
      name: form.fullName,
      role: form.role,
      project: form.project,
      status: "Hadir",
      overtimeHours: 0,
      basicSalary: Number(form.basicSalary),
      overtimeRate: Number(form.overtimeRate),
    };

    setSaving(true);
    try {
      // Ikuti pola yang sudah dipakai BaseDataManpowerWidget: simpan ke
      // backend supaya konsisten dan tersimpan permanen (bukan cuma di
      // memori tab ini). Kalau backend (localhost:3000) belum jalan, ini
      // akan gagal -> lihat catch di bawah.
      const res = await fetch("http://localhost:3000/api/manpower", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": role,
        },
        body: JSON.stringify(newManpower),
      });

      if (!res.ok) throw new Error("Gagal menyimpan ke server");
      const saved = await res.json();

      // Simpan ke DUA context sekaligus: employees (data pribadi, dibaca
      // widget ini) dan manpowerList (dibaca BaseDataManpowerWidget & widget
      // payroll lain).
      setEmployees((prev) => [newEmployee, ...prev]);
      setManpowerList((prev) => [saved, ...prev]);

      resetForm();
      setShowForm(false);
    } catch (err) {
      console.error(err);
      // Backend belum nyala / gagal -> tetap simpan lokal di kedua context
      // supaya kamu tetap bisa lanjut kerja di UI, tapi kasih tahu belum
      // ke-persist ke server.
      setEmployees((prev) => [newEmployee, ...prev]);
      setManpowerList((prev) => [newManpower, ...prev]);
      resetForm();
      setShowForm(false);
      alert(
        "Data tersimpan di tampilan, tapi GAGAL disimpan ke server (cek apakah backend di localhost:3000 sudah jalan)."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string) => {
    if (confirm("Hapus data karyawan beserta data finansialnya?")) {
      // Hapus dari kedua context supaya tidak nyangkut di BaseDataManpowerWidget
      setEmployees((prev) => prev.filter((e) => e.id !== id));
      setManpowerList((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const filtered = employees.filter(
    (e) =>
      e.fullName.toLowerCase().includes(search.toLowerCase()) ||
      e.nik.includes(search)
  );

  return (
    <Card>
      <div className="flex justify-between items-center mb-5">
        <div>
          <CardTitle>Database Karyawan</CardTitle>
          <p className="text-xs text-slate-400">
            Master Data Terpusat
          </p>
        </div>

        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-3 py-2 rounded-lg text-xs font-bold"
        >
          <Plus size={16} />
          Tambah Karyawan
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama / NIK..."
          className="w-full pl-10 pr-3 py-2 border rounded-lg text-sm"
        />
      </div>

      {/* TABEL DATABASE KARYAWAN */}
      <div className="overflow-x-auto mb-8">
        <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">
          Tabel Master: Database Karyawan
        </h3>
        <table className="w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="p-3 text-left">No KTP</th>
              <th className="p-3 text-left">Nama Lengkap</th>
              <th className="p-3 text-left">Tanggal Lahir</th>
              <th className="p-3 text-left">Nomor HP</th>
              <th className="p-3 text-left">Email</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((emp) => (
              <tr key={emp.id} className="border-t">
                <td className="p-3">{emp.nik}</td>
                <td className="p-3 font-semibold">{emp.fullName}</td>
                <td className="p-3">{emp.birthDate}</td>
                <td className="p-3">{emp.phone}</td>
                <td className="p-3">{emp.email}</td>
                <td className="p-3">
                  <div className="flex justify-center gap-2">
                    <button className="text-blue-600 hover:text-blue-800">
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(emp.id)}
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-8 text-slate-400">
                  Belum ada data karyawan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL FORM TERPADU (TAMBAH KARYAWAN & FINANSIAL SEKALIGUS) */}
      {showForm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-[650px] max-h-[90vh] overflow-y-auto p-6">
            <div className="flex justify-between mb-4 items-center">
              <div>
                <h2 className="font-bold text-lg">Tambah Karyawan Baru</h2>
                <p className="text-xs text-slate-400">
                  Informasi pribadi dan finansial akan disimpan secara
                  bersamaan, dan otomatis muncul di Base Data Manpower.
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6">
              {/* SECTION 1: DATA PRIBADI & KONTAK */}
              <div>
                <h3 className="text-sm font-bold text-blue-600 border-b pb-2 mb-4">
                  1. Informasi Pribadi & Kontak
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Nomor KTP (NIK)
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
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Nama Lengkap
                    </label>
                    <input
                      placeholder="Nama sesuai KTP"
                      value={form.fullName}
                      onChange={(e) =>
                        setForm({ ...form, fullName: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Tanggal Lahir
                    </label>
                    <input
                      type="date"
                      value={form.birthDate}
                      onChange={(e) =>
                        setForm({ ...form, birthDate: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Nomor Handphone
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
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-xs font-semibold text-slate-500">
                      Email
                    </label>
                    <input
                      type="email"
                      placeholder="nama@email.com"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: DATA PEKERJAAN & FINANSIAL */}
              <div>
                <h3 className="text-sm font-bold text-blue-600 border-b pb-2 mb-4">
                  2. Informasi Pekerjaan & Finansial (Payroll)
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Jabatan
                    </label>
                    <select
                      value={form.role}
                      onChange={(e) =>
                        setForm({ ...form, role: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 bg-white text-sm"
                    >
                      <option>Teknisi Lapangan</option>
                      <option>Supervisor</option>
                      <option>Safety Officer</option>
                      <option>Admin Proyek</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Project
                    </label>
                    <select
                      value={form.project}
                      onChange={(e) =>
                        setForm({ ...form, project: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 bg-white text-sm"
                    >
                      <option>Project Site Alpha</option>
                      <option>Project Site Beta</option>
                      <option>Project Site Gamma</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Gaji Pokok (Rp)
                    </label>
                    <input
                      type="number"
                      placeholder="Contoh: 4500000"
                      value={form.basicSalary}
                      onChange={(e) =>
                        setForm({ ...form, basicSalary: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-500">
                      Rate Lembur / Jam (Rp)
                    </label>
                    <input
                      type="number"
                      placeholder="Contoh: 25000"
                      value={form.overtimeRate}
                      onChange={(e) =>
                        setForm({ ...form, overtimeRate: e.target.value })
                      }
                      className="w-full mt-1 border rounded-lg p-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6 border-t pt-4">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-sm font-medium"
              >
                Batal
              </button>
              <button
                onClick={handleAdd}
                disabled={saving}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium"
              >
                {saving ? "Menyimpan..." : "Simpan Data Terpusat"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
