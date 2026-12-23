import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import cors from 'cors';
import compression from 'compression';
import { initDatabase } from './db/connection.js';
import { tunnelManager } from './services/tunnel.js';
import { whatsappService } from './services/whatsapp.js';
import { setupRouter } from './routes/setup.js';
import { authRouter } from './routes/auth.js';
import { shopsRouter } from './routes/shops.js';
import { usersRouter } from './routes/users.js';
import { catalogRouter } from './routes/catalog.js';
import { customersRouter } from './routes/customers.js';
import { appointmentsRouter } from './routes/appointments.js';
import { publicRouter } from './routes/public.js';
import { financeRouter } from './routes/finance.js';
import { notificationsRouter } from './routes/notifications.js';
import { calendarApiRouter, calendarPublicRouter } from './routes/calendar.js';
import { whatsappRouter } from './routes/whatsapp.js';
import { systemRouter } from './routes/system.js';

export interface ServerAppOptions {
  dbPath: string;
  dataDir: string;
  staticDir?: string;
  port?: number;
}

export function createServerApp(options: ServerAppOptions): Express {
  const port = options.port ?? 3847;
  initDatabase(options.dbPath);
  tunnelManager.configure({ dataDir: options.dataDir, port });
  whatsappService.configure({ dataDir: options.dataDir });

  const app = express();
  app.use(cors());
  app.use(
    compression({
      filter: (req, res) => {
        if (req.path.includes('/stream')) return false;
        return compression.filter(req, res);
      },
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'barbearia-drrock', version: '2.0.0' });
  });

  // Public & authenticated API routes
  app.use('/api/setup', setupRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/shops', shopsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/appointments', appointmentsRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/calendar', calendarApiRouter);
  app.use('/api/whatsapp', whatsappRouter);
  app.use('/api/system', systemRouter);

  // Public iCalendar (.ics) subscription feeds
  app.use('/ical', calendarPublicRouter);

  // Serve compiled React/PWA frontend
  if (options.staticDir && fs.existsSync(options.staticDir)) {
    app.use(express.static(options.staticDir));
    app.get(/^(?!\/api\/|\/ical\/).*/, (_req, res) => {
      res.sendFile(path.join(options.staticDir!, 'index.html'));
    });
  }

  return app;
}
