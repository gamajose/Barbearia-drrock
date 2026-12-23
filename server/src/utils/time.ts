export type DayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface DayHours {
  enabled: boolean;
  open: string;  // "09:00"
  close: string; // "20:00"
}

export type WeeklyHours = Record<DayKey, DayHours>;

const DAY_KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:00`;
}

export function todayDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToHHMM(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function addMinutesToLocalIso(isoStart: string, minutes: number): string {
  // isoStart: YYYY-MM-DDTHH:mm(:ss)
  const [datePart, timePart = '00:00:00'] = isoStart.split('T');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  const dt = new Date(y, (mo || 1) - 1, d || 1, h || 0, (mi || 0) + minutes, 0);
  return toLocalIso(dt);
}

export function getDayKey(dateStr: string): DayKey {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return DAY_KEYS[dt.getDay()];
}

export function formatDatePtBr(isoDateTime: string): string {
  const [datePart, timePart] = isoDateTime.split('T');
  const [y, m, d] = datePart.split('-');
  const hhmm = timePart ? timePart.slice(0, 5) : '';
  return hhmm ? `${d}/${m}/${y} às ${hhmm}` : `${d}/${m}/${y}`;
}

export function formatMoneyBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function computeAvailableSlots(params: {
  date: string; // YYYY-MM-DD
  durationMin: number;
  hours: WeeklyHours;
  busyIntervals: Array<{ start_time: string; end_time: string }>;
  stepMin?: number;
  allowPast?: boolean;
}): string[] {
  const { date, durationMin, hours, busyIntervals, stepMin = 30, allowPast = false } = params;
  const dayKey = getDayKey(date);
  const dayConfig = hours[dayKey];
  if (!dayConfig || !dayConfig.enabled) return [];

  const openMin = parseTimeToMinutes(dayConfig.open);
  const closeMin = parseTimeToMinutes(dayConfig.close);
  if (closeMin <= openMin) return [];

  const now = new Date();
  const isToday = date === todayDateStr();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const busyMin = busyIntervals.map((b) => {
    const startPart = (b.start_time.split('T')[1] || '00:00').slice(0, 5);
    const endPart = (b.end_time.split('T')[1] || '00:00').slice(0, 5);
    return {
      start: parseTimeToMinutes(startPart),
      end: parseTimeToMinutes(endPart),
    };
  });

  const slots: string[] = [];
  for (let start = openMin; start + durationMin <= closeMin; start += stepMin) {
    if (!allowPast && isToday && start <= nowMinutes + 10) continue;
    const end = start + durationMin;
    const conflict = busyMin.some((b) => start < b.end && end > b.start);
    if (!conflict) {
      slots.push(`${date}T${minutesToHHMM(start)}:00`);
    }
  }
  return slots;
}
