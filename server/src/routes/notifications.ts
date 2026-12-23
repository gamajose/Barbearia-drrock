import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { requireAuth, type AuthedRequest } from '../utils/auth.js';
import { newId } from '../utils/crypto.js';
import { eventBus } from '../services/eventBus.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/stream', (req: AuthedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const clientId = newId('sse');
  eventBus.addClient({
    id: clientId,
    userId: req.user!.id,
    role: req.user!.role,
    shopIds: req.user!.shopIds,
    res,
  });

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, clientId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    eventBus.removeClient(clientId);
  });
});

notificationsRouter.get('/', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 60').all()
      : db
          .prepare('SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT 60')
          .all(req.user!.id);
  res.json(rows);
});

notificationsRouter.post('/read-all', (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'ADMIN') {
    db.prepare('UPDATE notifications SET read = 1').run();
  } else {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user!.id);
  }
  res.json({ ok: true });
});

notificationsRouter.post('/:id/read', (req, res) => {
  getDb().prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});
