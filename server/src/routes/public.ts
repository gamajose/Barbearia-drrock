import { Router } from 'express';
import { z } from 'zod';
import { getDb, getSetting } from '../db/connection.js';
import { DEFAULT_OPENING_HOURS } from '../db/schema.js';
import { newId, normalizePhone, randomToken } from '../utils/crypto.js';
import { addMinutesToLocalIso, computeAvailableSlots, type WeeklyHours } from '../utils/time.js';
import { hasConflict } from './appointments.js';
import {
  dispatchBookingNotifications,
  dispatchCancellationNotifications,
  dispatchRescheduleNotifications,
} from '../services/notifications.js';
import { buildGoogleCalendarUrl } from '../services/ical.js';

export const publicRouter = Router();

// Public booking catalog (for /agendar and /agendar/:slug)
publicRouter.get('/info', (req, res) => {
  const db = getDb();
  const slug = typeof req.query.slug === 'string' ? req.query.slug : '';
  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');

  const shops = slug
    ? db.prepare('SELECT id, name, slug, phone, whatsapp, address, city, color, opening_hours FROM shops WHERE active = 1 AND slug = ?').all(slug)
    : db.prepare('SELECT id, name, slug, phone, whatsapp, address, city, color, opening_hours FROM shops WHERE active = 1 ORDER BY created_at').all();

  const services = db
    .prepare('SELECT id, shop_id, name, description, category, is_combo, duration_min, price_cents FROM services WHERE active = 1 ORDER BY is_combo DESC, category, name')
    .all();

  const barbers = db
    .prepare(
      `SELECT u.id, u.name, u.avatar_color, u.specialty, u.role
       FROM users u WHERE u.active = 1 ORDER BY u.name`
    )
    .all() as Array<Record<string, unknown>>;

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

  res.json({
    businessName,
    shops: (shops as Array<Record<string, unknown>>).map((s) => ({
      ...s,
      opening_hours: JSON.parse(String(s.opening_hours || JSON.stringify(DEFAULT_OPENING_HOURS))),
    })),
    services,
    barbers: barbers.map((b) => ({
      ...b,
      shopIds: shopMap.get(String(b.id)) || [],
    })),
  });
});

// Public available slots
publicRouter.get('/slots', (req, res) => {
  const shopId = String(req.query.shopId || '');
  const barberId = String(req.query.barberId || '');
  const serviceId = String(req.query.serviceId || '');
  const date = String(req.query.date || '');

  if (!shopId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Informe loja e data válida.' });
    return;
  }

  const db = getDb();
  const shop = db.prepare('SELECT opening_hours FROM shops WHERE id = ? AND active = 1').get(shopId) as
    | { opening_hours: string }
    | undefined;
  if (!shop) {
    res.status(404).json({ error: 'Unidade não encontrada' });
    return;
  }

  let durationMin = Math.max(15, Number(req.query.durationMin || 30));
  if (serviceId) {
    const svc = db.prepare('SELECT duration_min FROM services WHERE id = ?').get(serviceId) as
      | { duration_min: number }
      | undefined;
    if (svc) durationMin = svc.duration_min;
  }

  // If barberId === 'ANY', aggregate slots across all barbers assigned to this shop
  const candidateBarbers: Array<{ id: string; work_schedule: string | null }> = barberId && barberId !== 'ANY'
    ? (db.prepare('SELECT id, work_schedule FROM users WHERE id = ? AND active = 1').all(barberId) as Array<{
        id: string;
        work_schedule: string | null;
      }>)
    : (db
        .prepare(
          `SELECT u.id, u.work_schedule FROM users u
           JOIN user_shops us ON us.user_id = u.id
           WHERE us.shop_id = ? AND u.active = 1`
        )
        .all(shopId) as Array<{ id: string; work_schedule: string | null }>);

  const slotSet = new Map<string, string>(); // startTime -> first available barberId
  const shopHours: WeeklyHours = JSON.parse(shop.opening_hours || JSON.stringify(DEFAULT_OPENING_HOURS));

  for (const b of candidateBarbers) {
    const hours: WeeklyHours = b.work_schedule ? JSON.parse(b.work_schedule) : shopHours;
    const busy = db
      .prepare(
        `SELECT start_time, end_time FROM appointments
         WHERE barber_id = ? AND status NOT IN ('CANCELLED', 'NO_SHOW') AND start_time LIKE ?`
      )
      .all(b.id, `${date}%`) as Array<{ start_time: string; end_time: string }>;

    const slots = computeAvailableSlots({ date, durationMin, hours, busyIntervals: busy, stepMin: 30 });
    for (const s of slots) {
      if (!slotSet.has(s)) slotSet.set(s, b.id);
    }
  }

  const sorted = Array.from(slotSet.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([start_time, suggested_barber_id]) => ({ start_time, suggested_barber_id }));

  res.json({ date, durationMin, slots: sorted });
});

// Public customer self-booking
const publicBookSchema = z.object({
  shop_id: z.string().min(1),
  barber_id: z.string().min(1),
  service_id: z.string().min(1),
  start_time: z.string().min(16),
  customer_name: z.string().min(2),
  customer_phone: z.string().min(8),
  notes: z.string().optional().default(''),
});

publicRouter.post('/book', async (req, res) => {
  const parsed = publicBookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Preencha todos os campos obrigatórios.' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const svc = db.prepare('SELECT * FROM services WHERE id = ? AND active = 1').get(d.service_id) as
    | { id: string; name: string; duration_min: number; price_cents: number }
    | undefined;
  if (!svc) {
    res.status(404).json({ error: 'Serviço não encontrado' });
    return;
  }

  const normalizedStart = d.start_time.length === 16 ? `${d.start_time}:00` : d.start_time.slice(0, 19);
  const endTime = addMinutesToLocalIso(normalizedStart, svc.duration_min);

  if (hasConflict({ barberId: d.barber_id, startTime: normalizedStart, endTime })) {
    res.status(409).json({ error: 'Ops! Este horário acabou de ser ocupado. Escolha outro horário.' });
    return;
  }

  // Upsert customer by WhatsApp phone
  const cleanPhone = normalizePhone(d.customer_phone);
  const now = new Date().toISOString();
  let customer = db.prepare('SELECT id FROM customers WHERE phone = ?').get(cleanPhone) as { id: string } | undefined;
  if (!customer) {
    const cid = newId('cus');
    db.prepare(
      `INSERT INTO customers (id, name, phone, preferred_shop_id, preferred_barber_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(cid, d.customer_name.trim(), cleanPhone, d.shop_id, d.barber_id, now, now);
    customer = { id: cid };
  } else {
    db.prepare('UPDATE customers SET name = ?, updated_at = ? WHERE id = ?').run(d.customer_name.trim(), now, customer.id);
  }

  const aptId = newId('apt');
  const publicToken = randomToken(16);

  db.prepare(
    `INSERT INTO appointments (id, shop_id, barber_id, customer_id, service_id, service_name, start_time, end_time, duration_min, price_cents, status, notes, public_token, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?, 'ONLINE', ?, ?)`
  ).run(
    aptId,
    d.shop_id,
    d.barber_id,
    customer.id,
    svc.id,
    svc.name,
    normalizedStart,
    endTime,
    svc.duration_min,
    svc.price_cents,
    d.notes,
    publicToken,
    now,
    now
  );

  const whatsapp = await dispatchBookingNotifications(aptId, d.shop_id, d.barber_id, true);

  res.status(201).json({
    id: aptId,
    publicToken,
    managePath: `/a/${publicToken}`,
    whatsapp,
  });
});

// Self-service appointment details (opened directly from WhatsApp notification button/link!)
publicRouter.get('/appointment/:token', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
        a.*,
        s.name AS shop_name, s.address AS shop_address, s.phone AS shop_phone, s.color AS shop_color,
        u.name AS barber_name, u.specialty AS barber_specialty, u.avatar_color AS barber_color,
        c.name AS customer_name, c.phone AS customer_phone
       FROM appointments a
       JOIN shops s ON s.id = a.shop_id
       JOIN users u ON u.id = a.barber_id
       JOIN customers c ON c.id = a.customer_id
       WHERE a.public_token = ?`
    )
    .get(String(req.params.token)) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Agendamento não encontrado ou link inválido.' });
    return;
  }

  const googleCalendarUrl = buildGoogleCalendarUrl({
    id: String(row.id),
    shop_name: String(row.shop_name),
    shop_address: String(row.shop_address || ''),
    barber_name: String(row.barber_name),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone || ''),
    service_name: String(row.service_name),
    start_time: String(row.start_time),
    end_time: String(row.end_time),
    price_cents: Number(row.price_cents || 0),
    status: String(row.status),
    cancel_reason: String(row.cancel_reason || ''),
    notes: String(row.notes || ''),
    public_token: String(row.public_token),
    updated_at: String(row.updated_at),
  });

  res.json({
    businessName: getSetting(db, 'business_name', 'Barbearia Dr. Rock'),
    appointment: row,
    googleCalendarUrl,
    icsDownloadUrl: `/ical/event/${row.public_token}.ics`,
  });
});

// Client self-service CANCEL with reason -> notifies barber immediately!
publicRouter.post('/appointment/:token/cancel', async (req, res) => {
  const schema = z.object({
    reason: z.string().min(3, 'Por favor, informe o motivo do cancelamento.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Por favor, informe o motivo do cancelamento.' });
    return;
  }

  const db = getDb();
  const apt = db.prepare('SELECT * FROM appointments WHERE public_token = ?').get(String(req.params.token)) as
    | Record<string, unknown>
    | undefined;
  if (!apt) {
    res.status(404).json({ error: 'Agendamento não encontrado.' });
    return;
  }
  if (apt.status === 'COMPLETED' || apt.status === 'CANCELLED') {
    res.status(400).json({ error: 'Este agendamento já foi finalizado ou cancelado.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE appointments SET status = 'CANCELLED', cancel_reason = ?, cancelled_by = 'CUSTOMER', cancelled_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(parsed.data.reason.trim(), now, now, String(apt.id));

  await dispatchCancellationNotifications(
    String(apt.id),
    String(apt.shop_id),
    String(apt.barber_id),
    parsed.data.reason.trim()
  );

  res.json({ ok: true, status: 'CANCELLED', reason: parsed.data.reason.trim() });
});

// Client self-service RESCHEDULE -> frees old slot, books new slot, notifies barber & sends updated WhatsApp!
publicRouter.post('/appointment/:token/reschedule', async (req, res) => {
  const schema = z.object({
    start_time: z.string().min(16),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Escolha uma nova data e horário válidos.' });
    return;
  }

  const db = getDb();
  const apt = db.prepare('SELECT * FROM appointments WHERE public_token = ?').get(String(req.params.token)) as
    | Record<string, unknown>
    | undefined;
  if (!apt) {
    res.status(404).json({ error: 'Agendamento não encontrado.' });
    return;
  }
  if (apt.status === 'COMPLETED') {
    res.status(400).json({ error: 'Este agendamento já foi concluído e não pode ser remarcado.' });
    return;
  }

  const newStart = parsed.data.start_time.length === 16 ? `${parsed.data.start_time}:00` : parsed.data.start_time.slice(0, 19);
  const newEnd = addMinutesToLocalIso(newStart, Number(apt.duration_min));

  if (hasConflict({ barberId: String(apt.barber_id), startTime: newStart, endTime: newEnd, excludeAppointmentId: String(apt.id) })) {
    res.status(409).json({ error: 'Este horário já foi ocupado. Por favor escolha outro.' });
    return;
  }

  const oldStart = String(apt.start_time);
  db.prepare(
    `UPDATE appointments SET start_time = ?, end_time = ?, rescheduled_from = ?, status = 'CONFIRMED', cancel_reason = '', reminder_sent = 0, updated_at = ?
     WHERE id = ?`
  ).run(newStart, newEnd, oldStart, new Date().toISOString(), String(apt.id));

  await dispatchRescheduleNotifications(String(apt.id), String(apt.shop_id), String(apt.barber_id), oldStart);

  res.json({ ok: true, start_time: newStart, end_time: newEnd });
});
