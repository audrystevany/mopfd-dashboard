import React from 'react';
import { Role } from '../types';

interface PaklaringWidgetProps {
  role: Role;
}

export function PaklaringWidget({ role }: PaklaringWidgetProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-800">
        Modul Paklaring
      </h2>

      <p className="text-sm text-slate-500 mt-2">
        Halaman ini digunakan untuk membuat dan mengelola surat paklaring karyawan.
      </p>

      <div className="mt-">
        <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          + Buat Paklaring
        </button>
      </div>
    </div>
  );
}