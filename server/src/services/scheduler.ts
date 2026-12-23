import { getDb, getSetting } from '../db/connection.js';
import { toLocalIso } from '../utils/time.js';
import { loadAppointmentContext } from './notifications.js';
import { buildCustomerReminderMessage, whatsappService } from './whatsapp.js';

let timer: NodeJS.Timeout | null = null;

export function startReminderScheduler(): void {
  if (timer) return;
  timer = setInterval(() => {
    processUpcomingReminders().catch(() => {});
  }, 60_000);
}

export function stopReminderScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export async function processUpcomingReminders(): Promise<number> {
  const db = getDb();
  const hoursBefore = Math.max(0.5, Number(getSetting(db, 'reminder_hours_before', '2')) || 2);
  const now = new Date();
  const windowEnd = new Date(now.getTime() + hoursBefore * 3600_000);

  const nowIso = toLocalIso(now);
  const endIso = toLocalIso(windowEnd);

  const due = db
    .prepare(
      `SELECT id FROM appointments
       WHERE status IN ('CONFIRMED', 'PENDING')
         AND reminder_sent = 0
         AND start_time > ?
         AND start_time <= ?`
    )
    .all(nowIso, endIso) as Array<{ id: string }>;

  let count = 0;
  for (const row of due) {
    const ctx = loadAppointmentContext(row.id);
    if (!ctx || !ctx.customerPhone) continue;
    const msg = buildCustomerReminderMessage(ctx);
    const res = await whatsappService.sendText({
      phone: ctx.customerPhone,
      message: msg,
      appointmentId: row.id,
      recipientRole: 'CUSTOMER',
      eventType: 'REMINDER',
    });
    if (res.sent || res.status === 'QUEUED_MANUAL') {
      db.prepare('UPDATE appointments SET reminder_sent = 1 WHERE id = ?').run(row.id);
      count++;
    }
  }
  return count;
}
