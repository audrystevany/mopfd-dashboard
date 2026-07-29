import manpowerRoutes from "./routes/manpower";
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';

// Setup Supabase (opsional jika butuh validasi token dari backend)
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Middleware RBAC (Security First)
  const requireRole = (allowedRoles: string[]) => {
    return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
      // Dalam implementasi nyata, baca token dari headers: req.headers.authorization
      // Di sini kita gunakan mock user dari header untuk demo
      const userRole = req.headers['x-user-role'] as string;
      
      if (!userRole) {
         res.status(401).json({ error: 'Unauthorized: Missing role' });
         return;
      }
      
      if (!allowedRoles.includes(userRole) && userRole !== 'Super Admin') {
         res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
         return;
      }
      
      next();
    };
  };

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use("/api/manpower", manpowerRoutes);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
