import { PrismaClient } from '@prisma/client';
import { mockManpower } from './src/data.ts';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL?.replace(/^"|"$/g, ""),
    },
  },
});

async function main() {
  console.log('Start seeding...');

  for (const m of mockManpower) {
    await prisma.manpower.create({
      data: {
        employeeId: m.id,
        name: m.name,
        role: m.role,
        project: m.project,
        status: m.status,
        overtimeHours: m.overtimeHours,
        basicSalary: m.basicSalary || 0,
        allowance: m.allowance || 0,
        overtimeRate: m.overtimeRate || 0,
      }
    });
  }
  console.log('Seeding finished.');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
