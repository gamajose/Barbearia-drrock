import { Router } from 'express';
import { z } from 'zod';
import { getDb, getSetting } from '../db/connection.js';
import {
  hashPassword,
  loadAuthUser,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from '../utils/auth.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe e-mail e senha válidos.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, password_hash, role, active FROM users WHERE LOWER(email) = ?')
    .get(parsed.data.email.trim().toLowerCase()) as
    | { id: string; password_hash: string; role: 'ADMIN' | 'MANAGER' | 'BARBER'; active: number }
    | undefined;

  if (!row || !row.active || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    return;
  }

  const user = loadAuthUser(row.id);
  const token = signToken(row.id, row.role);
  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');

  res.json({ token, user, businessName });
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const profile = db
    .prepare(
      'SELECT id, name, email, phone, role, avatar_color, commission_rate, specialty, ical_token FROM users WHERE id = ?'
    )
    .get(req.user!.id);

  const shops =
    req.user!.role === 'ADMIN'
      ? db.prepare('SELECT id, name, slug, color, address, phone, active FROM shops WHERE active = 1 ORDER BY created_at').all()
      : db
          .prepare(
            `SELECT s.id, s.name, s.slug, s.color, s.address, s.phone, s.active
             FROM shops s JOIN user_shops us ON us.shop_id = s.id
             WHERE us.user_id = ? AND s.active = 1 ORDER BY s.created_at`
          )
          .all(req.user!.id);

  res.json({
    user: req.user,
    profile,
    shops,
    businessName: getSetting(db, 'business_name', 'Barbearia Dr. Rock'),
  });
});

authRouter.post('/change-password', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Senha atual incorreta.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(parsed.data.newPassword),
    req.user!.id
  );
  res.json({ ok: true });
});
