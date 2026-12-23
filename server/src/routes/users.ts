import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { DEFAULT_OPENING_HOURS } from '../db/schema.js';
import { hashPassword, requireAuth, requireRoles, type AuthedRequest } from '../utils/auth.js';
import { newId, normalizePhone, randomToken } from '../utils/crypto.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get('/', (req: AuthedRequest, res) => {
  const db = getDb();
  const shopFilter = typeof req.query.shopId === 'string' ? req.query.shopId : '';

  const users = db
    .prepare(
      `SELECT id, name, email, phone, role, avatar_color, commission_rate, specialty, ical_token, work_schedule, active, created_at
       FROM users ORDER BY active DESC, role ASC, name ASC`
    )
    .all() as Array<Record<string, string | number | null>>;

  const links = db.prepare('SELECT user_id, shop_id FROM user_shops').all() as Array<{
    user_id: string;
    shop_id: string;
  }>;
  const shopMap = new Map<string, string[]>();
  for (const l of links) {
    const arr = shopMap.get(l.user_id) || [];
    arr.push(l.shop_id);
    shopMap.set(l.user_id, arr);
  }

  let result = users.map((u) => ({
    ...u,
    id: String(u.id),
    role: String(u.role),
    shopIds: shopMap.get(String(u.id)) || [],
    work_schedule: u.work_schedule ? JSON.parse(String(u.work_schedule)) : DEFAULT_OPENING_HOURS,
  }));

  if (req.user!.role === 'BARBER') {
    result = result.filter((u) => u.id === req.user!.id);
  } else if (req.user!.role === 'MANAGER') {
    result = result.filter((u) => u.shopIds.some((sid) => req.user!.shopIds.includes(sid)));
  }

  if (shopFilter) {
    result = result.filter((u) => u.role === 'ADMIN' || u.shopIds.includes(shopFilter));
  }

  res.json(result);
});

const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional().default(''),
  role: z.enum(['ADMIN', 'MANAGER', 'BARBER']),
  avatar_color: z.string().optional().default('#f59e0b'),
  commission_rate: z.number().min(0).max(100).optional().default(50),
  specialty: z.string().optional().default(''),
  shopIds: z.array(z.string()).default([]),
  work_schedule: z.record(z.any()).optional(),
});

usersRouter.post('/', requireRoles('ADMIN', 'MANAGER'), (req: AuthedRequest, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do profissional inválidos', details: parsed.error.flatten() });
    return;
  }
  if (req.user!.role === 'MANAGER' && parsed.data.role === 'ADMIN') {
    res.status(403).json({ error: 'Apenas administradores podem criar contas Admin.' });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.trim().toLowerCase();
  const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
    return;
  }

  const id = newId('usr');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, phone, role, avatar_color, commission_rate, specialty, ical_token, work_schedule, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    parsed.data.name.trim(),
    email,
    hashPassword(parsed.data.password),
    normalizePhone(parsed.data.phone),
    parsed.data.role,
    parsed.data.avatar_color,
    parsed.data.commission_rate,
    parsed.data.specialty,
    randomToken(20),
    JSON.stringify(parsed.data.work_schedule || DEFAULT_OPENING_HOURS),
    now
  );

  const linkStmt = db.prepare('INSERT OR IGNORE INTO user_shops (user_id, shop_id) VALUES (?, ?)');
  for (const sid of parsed.data.shopIds) {
    linkStmt.run(id, sid);
  }

  res.status(201).json({
    id,
    name: parsed.data.name.trim(),
    email,
    phone: normalizePhone(parsed.data.phone),
    role: parsed.data.role,
    shopIds: parsed.data.shopIds,
  });
});

const updateUserSchema = createUserSchema.partial().extend({
  active: z.boolean().optional(),
});

usersRouter.put('/:id', requireRoles('ADMIN', 'MANAGER'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
  if (!current) {
    res.status(404).json({ error: 'Usuário não encontrado' });
    return;
  }

  const d = parsed.data;
  const newPassHash = d.password ? hashPassword(d.password) : String(current.password_hash);
  const schedule = d.work_schedule ? JSON.stringify(d.work_schedule) : String(current.work_schedule || JSON.stringify(DEFAULT_OPENING_HOURS));

  db.prepare(
    `UPDATE users SET name = ?, email = ?, password_hash = ?, phone = ?, role = ?, avatar_color = ?, commission_rate = ?, specialty = ?, work_schedule = ?, active = ?
     WHERE id = ?`
  ).run(
    d.name ?? current.name,
    d.email ? d.email.trim().toLowerCase() : current.email,
    newPassHash,
    d.phone !== undefined ? normalizePhone(d.phone) : current.phone,
    d.role ?? current.role,
    d.avatar_color ?? current.avatar_color,
    d.commission_rate ?? current.commission_rate,
    d.specialty ?? current.specialty,
    schedule,
    d.active !== undefined ? (d.active ? 1 : 0) : current.active,
    id
  );

  if (d.shopIds) {
    db.prepare('DELETE FROM user_shops WHERE user_id = ?').run(id);
    const linkStmt = db.prepare('INSERT OR IGNORE INTO user_shops (user_id, shop_id) VALUES (?, ?)');
    for (const sid of d.shopIds) linkStmt.run(id, sid);
  }

  res.json({ ok: true });
});

usersRouter.delete('/:id', requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Não é possível desativar sua própria conta.' });
    return;
  }
  getDb().prepare('UPDATE users SET active = 0 WHERE id = ?').run(id);
  res.json({ ok: true });
});
