import { getDb, getSetting } from '../db/connection.js';
import { newId } from '../utils/crypto.js';
import { formatDatePtBr } from '../utils/time.js';
import { eventBus } from './eventBus.js';
import {
  whatsappService,
  buildCustomerConfirmationMessage,
  buildBarberNewBookingMessage,
  buildBarberCancelMessage,
  buildBarberRescheduleMessage,
  type AppointmentMessageContext,
} from './whatsapp.js';

export function loadAppointmentContext(appointmentId: string): AppointmentMessageContext | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
        a.id, a.public_token, a.service_name, a.start_time, a.price_cents, a.cancel_reason, a.rescheduled_from,
        s.name AS shop_name, s.address AS shop_address,
        u.name AS barber_name, u.phone AS barber_phone,
        c.name AS customer_name, c.phone AS customer_phone
       FROM appointments a
       JOIN shops s ON s.id = a.shop_id
       JOIN users u ON u.id = a.barber_id
       JOIN customers c ON c.id = a.customer_id
       WHERE a.id = ?`
    )
    .get(appointmentId) as
    | {
        id: string;
        public_token: string;
        service_name: string;
        start_time: string;
        price_cents: number;
        cancel_reason: string;
        rescheduled_from: string;
        shop_name: string;
        shop_address: string;
        barber_name: string;
        barber_phone: string;
        customer_name: string;
        customer_phone: string;
      }
    | undefined;

  if (!row) return null;
  return {
    appointmentId: row.id,
    publicToken: row.public_token,
    businessName: getSetting(db, 'business_name', 'Barbearia Dr. Rock'),
    shopName: row.shop_name,
    shopAddress: row.shop_address || '',
    barberName: row.barber_name,
    barberPhone: row.barber_phone || '',
    customerName: row.customer_name,
    customerPhone: row.customer_phone || '',
    serviceName: row.service_name,
    startTime: row.start_time,
    priceCents: row.price_cents,
    cancelReason: row.cancel_reason || '',
    oldStartTime: row.rescheduled_from || '',
  };
}

export function createNotification(params: {
  userId?: string | null;
  shopId?: string | null;
  appointmentId?: string | null;
  type: 'NEW_BOOKING' | 'CANCELLED' | 'RESCHEDULED' | 'REMINDER' | 'SYSTEM';
  title: string;
  message: string;
}): void {
  const db = getDb();
  const id = newId('ntf');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, shop_id, appointment_id, type, title, message, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(id, params.userId || null, params.shopId || null, params.appointmentId || null, params.type, params.title, params.message, now);

  eventBus.broadcast(
    'notification:new',
    {
      id,
      user_id: params.userId || null,
      shop_id: params.shopId || null,
      appointment_id: params.appointmentId || null,
      type: params.type,
      title: params.title,
      message: params.message,
      read: 0,
      created_at: now,
    },
    { userId: params.userId || undefined, shopId: params.shopId || undefined }
  );
}

export async function dispatchBookingNotifications(
  appointmentId: string,
  shopId: string,
  barberId: string,
  sendWhatsapp = true
): Promise<{ customerWa?: { sent: boolean; waMeUrl: string }; barberWa?: { sent: boolean; waMeUrl: string } }> {
  const ctx = loadAppointmentContext(appointmentId);
  if (!ctx) return {};

  createNotification({
    userId: barberId,
    shopId,
    appointmentId,
    type: 'NEW_BOOKING',
    title: `Novo agendamento [${ctx.shopName}]`,
    message: `${ctx.customerName} agendou ${ctx.serviceName} para ${formatDatePtBr(ctx.startTime)}.`,
  });

  eventBus.broadcast('appointments:changed', { appointmentId, shopId, barberId });

  if (!sendWhatsapp) return {};

  const customerMsg = buildCustomerConfirmationMessage(ctx);
  const customerWa = await whatsappService.sendText({
    phone: ctx.customerPhone,
    message: customerMsg,
    appointmentId,
    recipientRole: 'CUSTOMER',
    eventType: 'CONFIRMATION',
  });

  let barberWa: { sent: boolean; waMeUrl: string } | undefined;
  if (ctx.barberPhone) {
    const barberMsg = buildBarberNewBookingMessage(ctx);
    barberWa = await whatsappService.sendText({
      phone: ctx.barberPhone,
      message: barberMsg,
      appointmentId,
      recipientRole: 'BARBER',
      eventType: 'BARBER_NEW',
    });
  }

  return { customerWa, barberWa };
}

export async function dispatchCancellationNotifications(
  appointmentId: string,
  shopId: string,
  barberId: string,
  reason: string
): Promise<void> {
  const ctx = loadAppointmentContext(appointmentId);
  if (!ctx) return;
  ctx.cancelReason = reason;

  createNotification({
    userId: barberId,
    shopId,
    appointmentId,
    type: 'CANCELLED',
    title: `Cancelamento [${ctx.shopName}]`,
    message: `${ctx.customerName} cancelou ${ctx.serviceName} (${formatDatePtBr(ctx.startTime)}). Motivo: ${reason || 'Não informado'}`,
  });

  eventBus.broadcast('appointments:changed', { appointmentId, shopId, barberId });

  if (ctx.barberPhone) {
    const msg = buildBarberCancelMessage(ctx);
    await whatsappService.sendText({
      phone: ctx.barberPhone,
      message: msg,
      appointmentId,
      recipientRole: 'BARBER',
      eventType: 'BARBER_CANCEL',
    });
  }
}

export async function dispatchRescheduleNotifications(
  appointmentId: string,
  shopId: string,
  barberId: string,
  oldStartTime: string
): Promise<void> {
  const ctx = loadAppointmentContext(appointmentId);
  if (!ctx) return;
  ctx.oldStartTime = oldStartTime;

  createNotification({
    userId: barberId,
    shopId,
    appointmentId,
    type: 'RESCHEDULED',
    title: `Remarcação [${ctx.shopName}]`,
    message: `${ctx.customerName} remarcou ${ctx.serviceName} de ${formatDatePtBr(oldStartTime)} para ${formatDatePtBr(ctx.startTime)}.`,
  });

  eventBus.broadcast('appointments:changed', { appointmentId, shopId, barberId });

  if (ctx.barberPhone) {
    const barberMsg = buildBarberRescheduleMessage(ctx);
    await whatsappService.sendText({
      phone: ctx.barberPhone,
      message: barberMsg,
      appointmentId,
      recipientRole: 'BARBER',
      eventType: 'BARBER_RESCHEDULE',
    });
  }

  if (ctx.customerPhone) {
    const custMsg = buildCustomerConfirmationMessage(ctx);
    await whatsappService.sendText({
      phone: ctx.customerPhone,
      message: custMsg,
      appointmentId,
      recipientRole: 'CUSTOMER',
      eventType: 'CONFIRMATION',
    });
  }
}
