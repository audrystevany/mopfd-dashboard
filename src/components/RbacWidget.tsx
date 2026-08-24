import React from 'react';
import { Shield, RotateCcw, Check, X, Info } from 'lucide-react';
import { Card, CardTitle } from './Card';
import { Role } from '../types';
import { cn } from '../lib/utils';

interface MenuItem {
  id: string;
  name: string;
  category: string;
}

interface RbacWidgetProps {
  currentRole: Role;
  menuItems: MenuItem[];
  rbacSettings: Record<Role, Record<string, boolean>>;
  onToggleAccess: (role: Role, moduleId: string) => void;
  onReset: () => void;
}

export function RbacWidget({
  currentRole,
  menuItems,
  rbacSettings,
  onToggleAccess,
  onReset,
}: RbacWidgetProps) {
  const roles: Role[] = [
    'Super Admin',
    'Admin',
    'HR & Payroll Mgr',
    'Project Manager',
    'Manpower / Staff'
  ];

  // Label yang ditampilkan ke user - nilai Role internal tetap 'Super Admin'
  // (dipakai di banyak pengecekan RBAC), cuma tampilannya yang diubah.
  const getRoleLabel = (r: Role): string => r;

  return (
    <Card className="col-span-1 md:col-span-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4 mb-6">
        <div>
          <div className="flex items-center space-x-2">
            <Shield className="w-5 h-5 text-blue-600" />
            <CardTitle className="mb-0">RBAC Configurator (Dynamic Permission Matrix)</CardTitle>
          </div>
          <p className="text-[10px] text-slate-400 font-mono uppercase mt-1">
            Configure access rights in real-time. Changes are applied instantly to the sidebar and dashboards.
          </p>
        </div>
        <button
          onClick={onReset}
          className="mt-3 sm:mt-0 flex items-center justify-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors border border-slate-200 gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Matrix
        </button>
      </div>

      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-start space-x-3 mb-6">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-800 leading-relaxed">
          <strong className="font-semibold">Interactive Simulation:</strong> You can select/deselect permission checkboxes for any role. 
          To test the permissions, simply switch your active role using the <strong className="font-semibold">VIEW AS</strong> selector in the top-right header, or click menu tabs to test access!
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-100 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <th className="py-3 px-4 min-w-[200px]">Modul Utama</th>
              {roles.map((r) => (
                <th 
                  key={r} 
                  className={cn(
                    "py-3 px-3 text-center min-w-[120px]",
                    currentRole === r && "bg-blue-50/50 text-blue-600"
                  )}
                >
                  <span className="block truncate">{getRoleLabel(r)}</span>
                  {currentRole === r && (
                    <span className="text-[8px] bg-blue-100 text-blue-700 font-bold px-1 py-0.5 rounded uppercase mt-0.5 inline-block">
                      Active
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-xs font-medium divide-y divide-slate-100">
            {menuItems.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-800">{item.name}</div>
                  <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">
                    {item.category}
                  </span>
                </td>
                {roles.map((r) => {
                  const allowed = rbacSettings[r]?.[item.id] ?? false;
                  return (
                    <td 
                      key={r} 
                      className={cn(
                        "py-3 px-3 text-center",
                        currentRole === r && "bg-blue-50/20"
                      )}
                    >
                      {/* Toggle dibikin dari elemen biasa (bukan trik pseudo-element
                          `after:`) supaya posisi bulatannya nggak gampang meleset
                          dan nggak nabrak label di sebelahnya. */}
                      <label className="inline-flex items-center justify-center cursor-pointer select-none gap-2">
                        <input
                          type="checkbox"
                          checked={allowed}
                          onChange={() => onToggleAccess(r, item.id)}
                          className="sr-only peer"
                        />
                        <span className={cn(
                          "relative inline-block w-9 h-5 rounded-full shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400",
                          allowed ? "bg-blue-600" : "bg-slate-200"
                        )}>
                          <span className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-white border border-slate-300 shadow-sm transition-all",
                            allowed ? "left-4.5" : "left-0.5"
                          )} />
                        </span>
                        <span className="text-[10px] font-mono w-6 text-left text-slate-500 shrink-0">
                          {allowed ? 'R/W' : 'NO'}
                        </span>
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}