import React, { useState } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { 
  Users, CalendarDays, Briefcase, TrendingUp, TrendingDown, Minus, 
  CheckCircle2, AlertCircle, XCircle, FileText, Activity, ShieldCheck,
  Search, Download, Upload, FileSpreadsheet, Plus, Trash2, Filter,
  ArrowLeft, Calendar, UserPlus, Info, Award, AlertTriangle, BarChart3, ChevronDown, ChevronUp
} from 'lucide-react';
import { Card, CardTitle } from './Card';
import { 
  mockAbsensi, mockInsurance, mockInvoices, mockKpi, 
  mockRecruitment, mockSalary, mockManpower
} from '../data';
import { useAppContext } from '../store';
import { cn } from '../lib/utils';
import { Role, Manpower } from '../types';
import { COLORS } from './constants';

export function OrgChartWidget({ role }: { role: Role }) {
  if (role === 'Manpower / Staff') return null;

  const data = [
    { level: 'C-Level', count: 5 },
    { level: 'VP & Directors', count: 12 },
    { level: 'Managers', count: 45 },
    { level: 'Supervisors', count: 120 },
    { level: 'Staff / Field', count: 1063 },
  ];

  return (
    <Card>
      <div className="mb-4">
        <CardTitle className="mb-0">Struktur & Level Jabatan</CardTitle>
        <span className="text-[10px] text-slate-400 font-mono uppercase mt-0.5 block">Organization Chart</span>
      </div>
      <div className="space-y-3 mt-4">
        {data.map((item, idx) => (
          <div key={item.level} className="flex items-center">
            <div className="w-24 text-sm text-slate-600 font-medium truncate">{item.level}</div>
            <div className="flex-1 ml-4 relative h-6 bg-slate-100 rounded-sm overflow-hidden">
              <div 
                className="absolute top-0 left-0 h-full bg-slate-300"
                style={{ width: `${Math.max((item.count / 1063) * 100, 2)}%`, backgroundColor: COLORS[idx % COLORS.length] }}
              />
            </div>
            <div className="w-12 text-right text-sm font-semibold text-slate-900 ml-4">{item.count}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

