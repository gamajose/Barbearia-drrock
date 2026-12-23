export function formatBRL(cents: number): string {
  return ((cents || 0) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function parseMoneyToCents(str: string): number {
  const clean = str.replace(/[^\d.,]/g, '').replace(',', '.');
  const num = parseFloat(clean);
  if (Number.isNaN(num)) return 0;
  return Math.round(num * 100);
}

export function formatDateTimeBr(iso: string): string {
  if (!iso) return '';
  const [datePart, timePart] = iso.split('T');
  const [y, m, d] = datePart.split('-');
  const hhmm = timePart ? timePart.slice(0, 5) : '';
  return hhmm ? `${d}/${m}/${y} às ${hhmm}` : `${d}/${m}/${y}`;
}

export function formatTimeBr(iso: string): string {
  if (!iso) return '';
  const timePart = iso.split('T')[1] || '';
  return timePart.slice(0, 5);
}

export function formatDateBr(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDaysIsoDate(baseDate: string, delta: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function formatPhoneDisplay(phone: string): string {
  const d = (phone || '').replace(/\D/g, '');
  const local = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return phone || '';
}

export const PAYMENT_LABELS: Record<string, string> = {
  PIX: 'PIX',
  CASH: 'Dinheiro',
  CREDIT: 'Cartão Crédito',
  DEBIT: 'Cartão Débito',
  OTHER: 'Outro',
};
