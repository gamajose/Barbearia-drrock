import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { getAllSettings, getDb, getDbPath, setSetting } from '../db/connection.js';
import { requireAuth, requireRoles } from '../utils/auth.js';
import { tunnelManager } from '../services/tunnel.js';

export const systemRouter = Router();
systemRouter.use(requireAuth);

systemRouter.get('/settings', requireRoles('ADMIN', 'MANAGER'), (_req, res) => {
  const all = getAllSettings(getDb());
  // Never expose JWT secret to frontend
  const { jwt_secret: _secret, ...safe } = all;
  res.json(safe);
});

systemRouter.put('/settings', requireRoles('ADMIN'), (req, res) => {
  const schema = z.object({
    business_name: z.string().min(2).optional(),
    public_base_url: z.string().optional(),
    tunnel_mode: z.enum(['quick', 'named']).optional(),
    tunnel_token: z.string().optional(),
    tunnel_autostart: z.boolean().optional(),
    reminder_hours_before: z.number().min(0.5).max(48).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Configurações inválidas' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  if (d.business_name !== undefined) setSetting(db, 'business_name', d.business_name.trim());
  if (d.public_base_url !== undefined) setSetting(db, 'public_base_url', d.public_base_url.trim().replace(/\/+$/, ''));
  if (d.tunnel_mode !== undefined) setSetting(db, 'tunnel_mode', d.tunnel_mode);
  if (d.tunnel_token !== undefined) setSetting(db, 'tunnel_token', d.tunnel_token.trim());
  if (d.tunnel_autostart !== undefined) setSetting(db, 'tunnel_autostart', String(d.tunnel_autostart));
  if (d.reminder_hours_before !== undefined) setSetting(db, 'reminder_hours_before', String(d.reminder_hours_before));

  res.json({ ok: true });
});

systemRouter.get('/tunnel/status', async (_req, res) => {
  const status = await tunnelManager.getStatus(true);
  res.json(status);
});

systemRouter.post('/tunnel/start', requireRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const status = await tunnelManager.start({
      mode: req.body?.mode,
      token: req.body?.token,
      customDomain: req.body?.customDomain,
    });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Falha ao iniciar túnel Cloudflare' });
  }
});

systemRouter.post('/tunnel/stop', requireRoles('ADMIN', 'MANAGER'), async (_req, res) => {
  tunnelManager.stop();
  res.json(await tunnelManager.getStatus(true));
});

systemRouter.get('/backup', requireRoles('ADMIN'), (_req, res) => {
  const dbPath = getDbPath();
  if (!dbPath || dbPath === ':memory:' || !fs.existsSync(dbPath)) {
    res.status(400).json({ error: 'Backup indisponível para banco em memória.' });
    return;
  }
  // Flush WAL checkpoint so backup file is self-contained
  try {
    getDb().exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch {
    // ignore
  }
  const dateStr = new Date().toISOString().slice(0, 10);
  res.download(dbPath, `barbearia-drrock-backup-${dateStr}.sqlite`);
});
