import { Router } from 'express';
import { z } from 'zod';
import { getDb, getSetting } from '../db/connection.js';
import { requireAuth } from '../utils/auth.js';
import { newId, normalizePhone } from '../utils/crypto.js';
import { buildWaMeUrl } from '../services/whatsapp.js';
import { tunnelManager } from '../services/tunnel.js';

export const customersRouter = Router();
customersRouter.use(requireAuth);

customersRouter.get('/', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const inactiveDays = Number(req.query.inactiveDays || 0);

  const rows = db
    .prepare(
      `SELECT
        c.*,
        COUNT(CASE WHEN a.status = 'COMPLETED' THEN 1 END) AS total_visits,
        COALESCE(SUM(CASE WHEN a.status = 'COMPLETED' THEN a.price_cents ELSE 0 END), 0) AS total_spent_cents,
        MAX(CASE WHEN a.status IN ('COMPLETED', 'CONFIRMED', 'IN_PROGRESS') THEN a.start_time END) AS last_visit,
        s.name AS preferred_shop_name,
        u.name AS preferred_barber_name
       FROM customers c
       LEFT JOIN appointments a ON a.customer_id = c.id
       LEFT JOIN shops s ON s.id = c.preferred_shop_id
       LEFT JOIN users u ON u.id = c.preferred_barber_id
       GROUP BY c.id
       ORDER BY COALESCE(last_visit, c.created_at) DESC`
    )
    .all() as Array<Record<string, string | number | null>>;

  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const bookingUrl = `${tunnelManager.getActivePublicBaseUrl()}/agendar`;

  let list = rows.map((r) => {
    const lastVisit = r.last_visit ? String(r.last_visit) : '';
    const daysSince = lastVisit
      ? Math.floor((Date.now() - new Date(lastVisit).getTime()) / 86400_000)
      : null;
    const msg = `Fala, ${r.name}! 🤘 Faz um tempinho que você não passa na *${businessName}*. Bora dar aquele talento no visual? Agende rapidinho aqui: ${bookingUrl}`;
    return {
      ...r,
      days_since_last_visit: daysSince,
      reengage_wa_url: r.phone ? buildWaMeUrl(String(r.phone), msg) : '',
    } as Record<string, string | number | null>;
  });

  if (q) {
    list = list.filter(
      (c) =>
        String(c.name).toLowerCase().includes(q) ||
        String(c.phone).toLowerCase().includes(q) ||
        String(c.notes || '').toLowerCase().includes(q)
    );
  }

  if (inactiveDays > 0) {
    list = list.filter((c) => c.days_since_last_visit !== null && Number(c.days_since_last_visit) >= inactiveDays);
  }

  res.json(list);
});

customersRouter.get('/:id/history', (req, res) => {
  const db = getDb();
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(String(req.params.id));
  if (!customer) {
    res.status(404).json({ error: 'Cliente não encontrado' });
    return;
  }
  const appointments = db
    .prepare(
      `SELECT a.*, s.name AS shop_name, u.name AS barber_name
       FROM appointments a
       JOIN shops s ON s.id = a.shop_id
       JOIN users u ON u.id = a.barber_id
       WHERE a.customer_id = ?
       ORDER BY a.start_time DESC LIMIT 50`
    )
    .all(String(req.params.id));

  res.json({ customer, appointments });
});

const customerSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(8),
  email: z.string().optional().default(''),
  birthday: z.string().optional().default(''),
  preferred_shop_id: z.string().nullable().optional(),
  preferred_barber_id: z.string().nullable().optional(),
  notes: z.string().optional().default(''),
});

customersRouter.post('/', (req, res) => {
  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe nome e WhatsApp válido do cliente.' });
    return;
  }
  const db = getDb();
  const id = newId('cus');
  const now = new Date().toISOString();
  const d = parsed.data;
  db.prepare(
    `INSERT INTO customers (id, name, phone, email, birthday, preferred_shop_id, preferred_barber_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.name.trim(),
    normalizePhone(d.phone),
    d.email,
    d.birthday,
    d.preferred_shop_id || null,
    d.preferred_barber_id || null,
    d.notes,
    now,
    now
  );
  res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
});

customersRouter.put('/:id', (req, res) => {
  const id = String(req.params.id);
  const parsed = customerSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos' });
    return;
  }
  const db = getDb();
  const cur = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
  if (!cur) {
    res.status(404).json({ error: 'Cliente não encontrado' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE customers SET name = ?, phone = ?, email = ?, birthday = ?, preferred_shop_id = ?, preferred_barber_id = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    d.name ?? cur.name,
    d.phone ? normalizePhone(d.phone) : cur.phone,
    d.email ?? cur.email,
    d.birthday ?? cur.birthday,
    d.preferred_shop_id !== undefined ? d.preferred_shop_id : cur.preferred_shop_id,
    d.preferred_barber_id !== undefined ? d.preferred_barber_id : cur.preferred_barber_id,
    d.notes ?? cur.notes,
    new Date().toISOString(),
    id
  );
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
});

customersRouter.delete('/:id', (req, res) => {
  getDb().prepare('DELETE FROM customers WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});
