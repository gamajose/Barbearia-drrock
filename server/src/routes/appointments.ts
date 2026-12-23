import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { DEFAULT_OPENING_HOURS } from '../db/schema.js';
import { requireAuth, type AuthedRequest } from '../utils/auth.js';
import { newId, normalizePhone, randomToken } from '../utils/crypto.js';
import { addMinutesToLocalIso, computeAvailableSlots, toLocalIso, type WeeklyHours } from '../utils/time.js';
import {
  dispatchBookingNotifications,
  dispatchCancellationNotifications,
  dispatchRescheduleNotifications,
  loadAppointmentContext,
} from '../services/notifications.js';
import { buildCustomerConfirmationMessage, whatsappService } from '../services/whatsapp.js';
import { buildGoogleCalendarUrl } from '../services/ical.js';
import { eventBus } from '../services/eventBus.js';

export const appointmentsRouter = Router();
appointmentsRouter.use(requireAuth);

export function hasConflict(params: {
  barberId: string;
  startTime: string;
  endTime: string;
  excludeAppointmentId?: string;
}): boolean {
  const db = getDb();
  const row = params.excludeAppointmentId
    ? db
        .prepare(
          `SELECT id FROM appointments
           WHERE barber_id = ? AND id != ?
             AND status NOT IN ('CANCELLED', 'NO_SHOW')
             AND start_time < ? AND end_time > ?
           LIMIT 1`
        )
        .get(params.barberId, params.excludeAppointmentId, params.endTime, params.startTime)
    : db
        .prepare(
          `SELECT id FROM appointments
           WHERE barber_id = ?
             AND status NOT IN ('CANCELLED', 'NO_SHOW')
             AND start_time < ? AND end_time > ?
           LIMIT 1`
        )
        .get(params.barberId, params.endTime, params.startTime);
  return Boolean(row);
}

appointmentsRouter.get('/slots', (req, res) => {
  const shopId = String(req.query.shopId || '');
  const barberId = String(req.query.barberId || '');
  const date = String(req.query.date || '');
  const durationMin = Math.max(10, Number(req.query.durationMin || 30));

  if (!shopId || !barberId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Informe shopId, barberId e date (YYYY-MM-DD).' });
    return;
  }

  const db = getDb();
  const shop = db.prepare('SELECT opening_hours FROM shops WHERE id = ?').get(shopId) as
    | { opening_hours: string }
    | undefined;
  const barber = db.prepare('SELECT work_schedule FROM users WHERE id = ?').get(barberId) as
    | { work_schedule: string | null }
    | undefined;

  if (!shop || !barber) {
    res.status(404).json({ error: 'Loja ou barbeiro não encontrado.' });
    return;
  }

  const hours: WeeklyHours = barber.work_schedule
    ? JSON.parse(barber.work_schedule)
    : JSON.parse(shop.opening_hours || JSON.stringify(DEFAULT_OPENING_HOURS));

  const busy = db
    .prepare(
      `SELECT start_time, end_time FROM appointments
       WHERE barber_id = ?
         AND status NOT IN ('CANCELLED', 'NO_SHOW')
         AND start_time LIKE ?`
    )
    .all(barberId, `${date}%`) as Array<{ start_time: string; end_time: string }>;

  const slots = computeAvailableSlots({
    date,
    durationMin,
    hours,
    busyIntervals: busy,
    stepMin: 30,
    allowPast: req.query.allowPast === 'true',
  });

  res.json({ date, slots });
});

appointmentsRouter.get('/', (req: AuthedRequest, res) => {
  const db = getDb();
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';
  const shopId = typeof req.query.shopId === 'string' ? req.query.shopId : '';
  const barberId = typeof req.query.barberId === 'string' ? req.query.barberId : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';

  const where: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (req.user!.role === 'BARBER') {
    where.push('a.barber_id = ?');
    params.push(req.user!.id);
  } else if (req.user!.role === 'MANAGER') {
    const allowed = req.user!.shopIds;
    if (allowed.length === 0) {
      res.json([]);
      return;
    }
    where.push(`a.shop_id IN (${allowed.map(() => '?').join(',')})`);
    params.push(...allowed);
  }

  if (shopId && shopId !== 'ALL') {
    where.push('a.shop_id = ?');
    params.push(shopId);
  }
  if (barberId && barberId !== 'ALL') {
    where.push('a.barber_id = ?');
    params.push(barberId);
  }
  if (status && status !== 'ALL') {
    where.push('a.status = ?');
    params.push(status);
  }
  if (from) {
    where.push('a.start_time >= ?');
    params.push(from.length === 10 ? `${from}T00:00:00` : from);
  }
  if (to) {
    where.push('a.start_time <= ?');
    params.push(to.length === 10 ? `${to}T23:59:59` : to);
  }

  const rows = db
    .prepare(
      `SELECT
        a.*,
        s.name AS shop_name, s.color AS shop_color, s.address AS shop_address,
        u.name AS barber_name, u.avatar_color AS barber_color, u.phone AS barber_phone,
        c.name AS customer_name, c.phone AS customer_phone
       FROM appointments a
       JOIN shops s ON s.id = a.shop_id
       JOIN users u ON u.id = a.barber_id
       JOIN customers c ON c.id = a.customer_id
       WHERE ${where.join(' AND ')}
       ORDER BY a.start_time ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const enriched = rows.map((r) => ({
    ...r,
    google_calendar_url: buildGoogleCalendarUrl({
      id: String(r.id),
      shop_name: String(r.shop_name),
      shop_address: String(r.shop_address || ''),
      barber_name: String(r.barber_name),
      customer_name: String(r.customer_name),
      customer_phone: String(r.customer_phone || ''),
      service_name: String(r.service_name),
      start_time: String(r.start_time),
      end_time: String(r.end_time),
      price_cents: Number(r.price_cents || 0),
      status: String(r.status),
      cancel_reason: String(r.cancel_reason || ''),
      notes: String(r.notes || ''),
      public_token: String(r.public_token),
      updated_at: String(r.updated_at),
    }),
  }));

  res.json(enriched);
});

const createApptSchema = z.object({
  shop_id: z.string().min(1),
  barber_id: z.string().min(1),
  customer_id: z.string().optional(),
  customer_name: z.string().optional(),
  customer_phone: z.string().optional(),
  service_id: z.string().nullable().optional(),
  service_name: z.string().optional(),
  start_time: z.string().min(16),
  duration_min: z.number().int().min(5).optional(),
  price_cents: z.number().int().min(0).optional(),
  notes: z.string().optional().default(''),
  send_whatsapp: z.boolean().optional().default(true),
});

appointmentsRouter.post('/', async (req: AuthedRequest, res) => {
  const parsed = createApptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do agendamento inválidos', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const d = parsed.data;

  // Resolve or create customer
  let customerId = d.customer_id || '';
  if (!customerId) {
    if (!d.customer_name || !d.customer_phone) {
      res.status(400).json({ error: 'Selecione um cliente ou informe nome e WhatsApp.' });
      return;
    }
    const cleanPhone = normalizePhone(d.customer_phone);
    const existing = db.prepare('SELECT id FROM customers WHERE phone = ?').get(cleanPhone) as { id: string } | undefined;
    if (existing) {
      customerId = existing.id;
    } else {
      customerId = newId('cus');
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO customers (id, name, phone, preferred_shop_id, preferred_barber_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(customerId, d.customer_name.trim(), cleanPhone, d.shop_id, d.barber_id, now, now);
    }
  }

  // Resolve service
  let serviceName = d.service_name || '';
  let durationMin = d.duration_min || 30;
  let priceCents = d.price_cents ?? 0;

  if (d.service_id) {
    const svc = db.prepare('SELECT name, duration_min, price_cents FROM services WHERE id = ?').get(d.service_id) as
      | { name: string; duration_min: number; price_cents: number }
      | undefined;
    if (svc) {
      if (!serviceName) serviceName = svc.name;
      if (!d.duration_min) durationMin = svc.duration_min;
      if (d.price_cents === undefined) priceCents = svc.price_cents;
    }
  }
  if (!serviceName) serviceName = 'Atendimento';

  const normalizedStart = d.start_time.length === 16 ? `${d.start_time}:00` : d.start_time.slice(0, 19);
  const endTime = addMinutesToLocalIso(normalizedStart, durationMin);

  if (hasConflict({ barberId: d.barber_id, startTime: normalizedStart, endTime })) {
    res.status(409).json({ error: 'Este barbeiro já possui um agendamento neste horário.' });
    return;
  }

  const id = newId('apt');
  const publicToken = randomToken(16);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO appointments (id, shop_id, barber_id, customer_id, service_id, service_name, start_time, end_time, duration_min, price_cents, status, notes, public_token, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?, 'PANEL', ?, ?)`
  ).run(
    id,
    d.shop_id,
    d.barber_id,
    customerId,
    d.service_id || null,
    serviceName,
    normalizedStart,
    endTime,
    durationMin,
    priceCents,
    d.notes,
    publicToken,
    now,
    now
  );

  const waResult = await dispatchBookingNotifications(id, d.shop_id, d.barber_id, d.send_whatsapp);
  const created = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);

  res.status(201).json({ appointment: created, whatsapp: waResult });
});

// Status update / Checkout (marks COMPLETED & records INCOME + Barber Commission)
appointmentsRouter.patch('/:id/status', async (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    status: z.enum(['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
    payment_method: z.enum(['PIX', 'CASH', 'CREDIT', 'DEBIT', 'OTHER']).optional(),
    cancel_reason: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Status inválido' });
    return;
  }

  const db = getDb();
  const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!apt) {
    res.status(404).json({ error: 'Agendamento não encontrado' });
    return;
  }

  const { status, payment_method, cancel_reason } = parsed.data;
  const now = new Date().toISOString();

  if (status === 'CANCELLED') {
    db.prepare(
      `UPDATE appointments SET status = 'CANCELLED', cancel_reason = ?, cancelled_by = ?, cancelled_at = ?, updated_at = ? WHERE id = ?`
    ).run(cancel_reason || '', req.user!.role, now, now, id);
    await dispatchCancellationNotifications(id, String(apt.shop_id), String(apt.barber_id), cancel_reason || 'Cancelado pela barbearia');
  } else if (status === 'COMPLETED') {
    const method = payment_method || String(apt.payment_method || 'PIX');
    db.prepare(
      `UPDATE appointments SET status = 'COMPLETED', payment_method = ?, paid = 1, updated_at = ? WHERE id = ?`
    ).run(method, now, id);

    // Avoid duplicate transaction for the same appointment
    const existingTrx = db.prepare('SELECT id FROM transactions WHERE appointment_id = ?').get(id);
    if (!existingTrx) {
      const barber = db.prepare('SELECT commission_rate FROM users WHERE id = ?').get(String(apt.barber_id)) as
        | { commission_rate: number }
        | undefined;
      const svc = apt.service_id
        ? (db.prepare('SELECT commission_rate FROM services WHERE id = ?').get(String(apt.service_id)) as
            | { commission_rate: number | null }
            | undefined)
        : undefined;
      const customer = db.prepare('SELECT name FROM customers WHERE id = ?').get(String(apt.customer_id)) as
        | { name: string }
        | undefined;

      const rate = svc?.commission_rate ?? barber?.commission_rate ?? 50;
      const priceCents = Number(apt.price_cents || 0);
      const commissionCents = Math.round(priceCents * (rate / 100));

      db.prepare(
        `INSERT INTO transactions (id, shop_id, appointment_id, barber_id, customer_id, type, category, description, amount_cents, commission_cents, commission_paid, payment_method, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'INCOME', 'Serviço', ?, ?, ?, 0, ?, ?, ?)`
      ).run(
        newId('trx'),
        String(apt.shop_id),
        id,
        String(apt.barber_id),
        String(apt.customer_id),
        `${apt.service_name} — ${customer?.name || 'Cliente'}`,
        priceCents,
        commissionCents,
        method,
        toLocalIso(new Date()),
        now
      );
    }
    eventBus.broadcast('appointments:changed', { appointmentId: id, shopId: apt.shop_id, barberId: apt.barber_id });
  } else {
    db.prepare('UPDATE appointments SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
    eventBus.broadcast('appointments:changed', { appointmentId: id, shopId: apt.shop_id, barberId: apt.barber_id });
  }

  res.json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));
});

appointmentsRouter.patch('/:id/reschedule', async (req, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    start_time: z.string().min(16),
    barber_id: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Novo horário inválido' });
    return;
  }

  const db = getDb();
  const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!apt) {
    res.status(404).json({ error: 'Agendamento não encontrado' });
    return;
  }

  const newBarberId = parsed.data.barber_id || String(apt.barber_id);
  const newStart = parsed.data.start_time.length === 16 ? `${parsed.data.start_time}:00` : parsed.data.start_time.slice(0, 19);
  const newEnd = addMinutesToLocalIso(newStart, Number(apt.duration_min));

  if (hasConflict({ barberId: newBarberId, startTime: newStart, endTime: newEnd, excludeAppointmentId: id })) {
    res.status(409).json({ error: 'Horário indisponível para este barbeiro.' });
    return;
  }

  const oldStart = String(apt.start_time);
  db.prepare(
    `UPDATE appointments SET barber_id = ?, start_time = ?, end_time = ?, rescheduled_from = ?, status = 'CONFIRMED', reminder_sent = 0, updated_at = ?
     WHERE id = ?`
  ).run(newBarberId, newStart, newEnd, oldStart, new Date().toISOString(), id);

  await dispatchRescheduleNotifications(id, String(apt.shop_id), newBarberId, oldStart);
  res.json(db.prepare('SELECT * FROM appointments WHERE id = ?').get(id));
});

appointmentsRouter.post('/:id/resend-whatsapp', async (req, res) => {
  const id = String(req.params.id);
  const ctx = loadAppointmentContext(id);
  if (!ctx) {
    res.status(404).json({ error: 'Agendamento não encontrado' });
    return;
  }
  const msg = buildCustomerConfirmationMessage(ctx);
  const result = await whatsappService.sendText({
    phone: ctx.customerPhone,
    message: msg,
    appointmentId: id,
    recipientRole: 'CUSTOMER',
    eventType: 'CONFIRMATION',
  });
  res.json(result);
});
