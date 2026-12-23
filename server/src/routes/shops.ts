import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { DEFAULT_OPENING_HOURS } from '../db/schema.js';
import { requireAuth, requireRoles, type AuthedRequest } from '../utils/auth.js';
import { newId, normalizePhone, randomToken, slugify } from '../utils/crypto.js';

export const shopsRouter = Router();

shopsRouter.use(requireAuth);

shopsRouter.get('/', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare('SELECT * FROM shops ORDER BY active DESC, created_at ASC').all()
      : db
          .prepare(
            `SELECT s.* FROM shops s
             JOIN user_shops us ON us.shop_id = s.id
             WHERE us.user_id = ?
             ORDER BY s.active DESC, s.created_at ASC`
          )
          .all(req.user!.id);

  const parsed = (rows as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    opening_hours: JSON.parse(String(r.opening_hours || JSON.stringify(DEFAULT_OPENING_HOURS))),
  }));
  res.json(parsed);
});

const shopSchema = z.object({
  name: z.string().min(2),
  slug: z.string().optional(),
  phone: z.string().optional().default(''),
  whatsapp: z.string().optional().default(''),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  color: z.string().optional().default('#f59e0b'),
  opening_hours: z.record(z.any()).optional(),
  active: z.boolean().optional().default(true),
});

shopsRouter.post('/', requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const parsed = shopSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados da loja inválidos', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const id = newId('shp');
  let slug = slugify(parsed.data.slug || parsed.data.name);
  const exists = db.prepare('SELECT id FROM shops WHERE slug = ?').get(slug);
  if (exists) slug = `${slug}-${Math.floor(100 + Math.random() * 900)}`;

  const now = new Date().toISOString();
  const hours = JSON.stringify(parsed.data.opening_hours || DEFAULT_OPENING_HOURS);

  db.prepare(
    `INSERT INTO shops (id, name, slug, phone, whatsapp, address, city, color, opening_hours, ical_token, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    parsed.data.name.trim(),
    slug,
    parsed.data.phone,
    normalizePhone(parsed.data.whatsapp || parsed.data.phone),
    parsed.data.address,
    parsed.data.city,
    parsed.data.color,
    hours,
    randomToken(20),
    parsed.data.active ? 1 : 0,
    now
  );

  // Auto-link creator admin to the new shop
  db.prepare('INSERT OR IGNORE INTO user_shops (user_id, shop_id) VALUES (?, ?)').run(req.user!.id, id);

  const created = db.prepare('SELECT * FROM shops WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ ...created, opening_hours: JSON.parse(String(created.opening_hours)) });
});

shopsRouter.put('/:id', requireRoles('ADMIN', 'MANAGER'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  if (req.user!.role !== 'ADMIN' && !req.user!.shopIds.includes(id)) {
    res.status(403).json({ error: 'Sem acesso a esta unidade' });
    return;
  }

  const parsed = shopSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const current = db.prepare('SELECT * FROM shops WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
  if (!current) {
    res.status(404).json({ error: 'Loja não encontrada' });
    return;
  }

  const data = parsed.data;
  const slug = data.slug ? slugify(data.slug) : String(current.slug);
  const hours = data.opening_hours ? JSON.stringify(data.opening_hours) : String(current.opening_hours);

  db.prepare(
    `UPDATE shops SET name = ?, slug = ?, phone = ?, whatsapp = ?, address = ?, city = ?, color = ?, opening_hours = ?, active = ?
     WHERE id = ?`
  ).run(
    data.name ?? current.name,
    slug,
    data.phone ?? current.phone,
    data.whatsapp !== undefined ? normalizePhone(data.whatsapp) : current.whatsapp,
    data.address ?? current.address,
    data.city ?? current.city,
    data.color ?? current.color,
    hours,
    data.active !== undefined ? (data.active ? 1 : 0) : current.active,
    id
  );

  const updated = db.prepare('SELECT * FROM shops WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ ...updated, opening_hours: JSON.parse(String(updated.opening_hours)) });
});

shopsRouter.delete('/:id', requireRoles('ADMIN'), (req, res) => {
  const db = getDb();
  const count = (db.prepare('SELECT COUNT(*) AS c FROM shops WHERE active = 1').get() as { c: number }).c;
  if (count <= 1) {
    res.status(400).json({ error: 'Você precisa manter pelo menos 1 unidade ativa.' });
    return;
  }
  db.prepare('UPDATE shops SET active = 0 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});
