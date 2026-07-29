const fs = require('fs');

function addImport(file, importLine) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  const lastImportIndex = lines.findLastIndex(line => line.startsWith('import '));
  lines.splice(lastImportIndex + 1, 0, importLine);
  fs.writeFileSync(file, lines.join('\n'));
}

addImport('src/components/AttendanceWidget.tsx', "import { STATUS_COLORS, COLORS } from './constants';");
addImport('src/components/OrgChartWidget.tsx', "import { COLORS } from './constants';");
addImport('src/components/RecruitmentWidget.tsx', "import { ProjectRecruitment, DEFAULT_PROJECT_RECRUITMENT } from './constants';");

const orgChartContent = fs.readFileSync('src/components/OrgChartWidget.tsx', 'utf8');
const newOrgChartContent = orgChartContent.replace(/interface ProjectRecruitment[\s\S]*/, '');
fs.writeFileSync('src/components/OrgChartWidget.tsx', newOrgChartContent);

