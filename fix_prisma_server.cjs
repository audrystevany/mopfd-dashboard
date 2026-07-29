const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');
code = code.replace(
  'const prisma = new PrismaClient();',
  `const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL?.replace(/^"|"$/g, ""),
    },
  },
});`
);
fs.writeFileSync('server.ts', code);
