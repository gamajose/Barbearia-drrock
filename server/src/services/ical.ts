import { formatMoneyBrl } from '../utils/time.js';
import { buildSelfServiceUrl } from './whatsapp.js';

export interface ICalAppointment {
  id: string;
  shop_name: string;
  shop_address: string;
  barber_name: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  start_time: string;
  end_time: string;
  price_cents: number;
  status: string;
  cancel_reason: string;
  notes: string;
  public_token: string;
  updated_at: string;
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function toIcsLocalDateTime(localIso: string): string {
  // YYYY-MM-DDTHH:mm:ss -> YYYYMMDDTHHMMSS
  return localIso.replace(/[-:]/g, '').slice(0, 15);
}

function toIcsUtcStamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return toIcsLocalDateTime(new Date().toISOString()) + 'Z';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}${pad(dt.getUTCSeconds())}Z`;
}

export function generateIcsFeed(params: {
  calendarName: string;
  timezone?: string;
  appointments: ICalAppointment[];
  includeShopPrefix?: boolean;
}): string {
  const tz = params.timezone || 'America/Sao_Paulo';
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Barbearia Dr. Rock//Barber OS 2.0//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(params.calendarName)}`,
    `X-WR-TIMEZONE:${tz}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
  ];

  for (const apt of params.appointments) {
    const isCancelled = apt.status === 'CANCELLED';
    const prefix = params.includeShopPrefix !== false ? `[${apt.shop_name}] ` : '';
    const cancelPrefix = isCancelled ? '[CANCELADO] ' : '';
    const summary = `${cancelPrefix}${prefix}${apt.service_name} — ${apt.customer_name}`;

    const descLines = [
      `Cliente: ${apt.customer_name}`,
      apt.customer_phone ? `WhatsApp: ${apt.customer_phone}` : null,
      `Barbeiro: ${apt.barber_name}`,
      `Unidade: ${apt.shop_name}`,
      `Serviço: ${apt.service_name}`,
      `Valor: ${formatMoneyBrl(apt.price_cents)}`,
      `Status: ${apt.status}`,
      apt.cancel_reason ? `Motivo do cancelamento: ${apt.cancel_reason}` : null,
      apt.notes ? `Observações: ${apt.notes}` : null,
      `Link de autoatendimento: ${buildSelfServiceUrl(apt.public_token)}`,
    ].filter(Boolean) as string[];

    lines.push(
      'BEGIN:VEVENT',
      `UID:${apt.id}@barbearia-drrock.local`,
      `DTSTAMP:${toIcsUtcStamp(apt.updated_at)}`,
      `DTSTART;TZID=${tz}:${toIcsLocalDateTime(apt.start_time)}`,
      `DTEND;TZID=${tz}:${toIcsLocalDateTime(apt.end_time)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(descLines.join('\n'))}`,
      apt.shop_address ? `LOCATION:${escapeIcs(`${apt.shop_name} — ${apt.shop_address}`)}` : `LOCATION:${escapeIcs(apt.shop_name)}`,
      `STATUS:${isCancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`Lembrete: ${summary}`)}`,
      'TRIGGER:-PT30M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function buildGoogleCalendarUrl(apt: ICalAppointment): string {
  const start = toIcsLocalDateTime(apt.start_time);
  const end = toIcsLocalDateTime(apt.end_time);
  const title = `[${apt.shop_name}] ${apt.service_name} — ${apt.barber_name}`;
  const details = `Barbeiro: ${apt.barber_name}\nCliente: ${apt.customer_name}\nValor: ${formatMoneyBrl(apt.price_cents)}\nCancelar ou remarcar: ${buildSelfServiceUrl(apt.public_token)}`;
  const loc = apt.shop_address ? `${apt.shop_name}, ${apt.shop_address}` : apt.shop_name;
  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
    location: loc,
    ctz: 'America/Sao_Paulo',
  });
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}
