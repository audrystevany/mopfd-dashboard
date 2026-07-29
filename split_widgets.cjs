const fs = require('fs');
const path = require('path');

const content = fs.readFileSync('src/components/Widgets.tsx', 'utf8');

const regex = /export function ([a-zA-Z0-9_]+)[\s\S]*?(?=\nexport function |$)/g;

const matches = [];
let match;
while ((match = regex.exec(content)) !== null) {
  matches.push({ name: match[1], content: match[0] });
}

const baseImports = `import React, { useState } from 'react';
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

`;

for (const m of matches) {
  const filename = `src/components/${m.name}.tsx`;
  fs.writeFileSync(filename, baseImports + m.content);
  console.log(`Created ${filename}`);
}

const indexContent = matches.map(m => `export { ${m.name} } from './${m.name}';`).join('\n') + '\n';
fs.writeFileSync('src/components/Widgets.tsx', indexContent);
console.log('Updated Widgets.tsx with exports');

