import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, requireRoles, type AuthedRequest } from '../utils/auth.js';
import { newId } from '../utils/crypto.js';
import { toLocalIso } from '../utils/time.js';

export const financeRouter = Router();
financeRouter.use(requireAuth);

financeRouter.get('/summary', (req: AuthedRequest, res) => {
  const db = getDb();
  const from = typeof req.query.from === 'string' && req.query.from ? `${req.query.from.slice(0, 10)}T00:00:00` : '2000-01-01T00:00:00';
  const to = typeof req.query.to === 'string' && req.query.to ? `${req.query.to.slice(0, 10)}T23:59:59` : '2099-12-31T23:59:59';
  const shopId = typeof req.query.shopId === 'string' ? req.query.shopId : '';

  const where: string[] = ['t.occurred_at >= ?', 't.occurred_at <= ?'];
  const params: Array<string | number> = [from, to];

  if (req.user!.role === 'BARBER') {
    where.push('t.barber_id = ?');
    params.push(req.user!.id);
  } else if (req.user!.role === 'MANAGER') {
    const allowed = req.user!.shopIds;
    if (allowed.length === 0) {
      res.json({ totals: {}, byShop: [], commissions: [], transactions: [] });
      return;
    }
    where.push(`t.shop_id IN (${allowed.map(() => '?').join(',')})`);
    params.push(...allowed);
  }

  if (shopId && shopId !== 'ALL') {
    where.push('t.shop_id = ?');
    params.push(shopId);
  }

  const whereSql = where.join(' AND ');

  const totals = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.amount_cents ELSE 0 END), 0) AS gross_income_cents,
        COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' THEN t.amount_cents ELSE 0 END), 0) AS expenses_cents,
        COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.commission_cents ELSE 0 END), 0) AS total_commissions_cents,
        COALESCE(SUM(CASE WHEN t.type = 'INCOME' AND t.commission_paid = 0 THEN t.commission_cents ELSE 0 END), 0) AS pending_commissions_cents,
        COUNT(CASE WHEN t.type = 'INCOME' THEN 1 END) AS sales_count
       FROM transactions t WHERE ${whereSql}`
    )
    .get(...params) as Record<string, number>;

  const byShop = db
    .prepare(
      `SELECT
        s.id AS shop_id, s.name AS shop_name, s.color AS shop_color,
        COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.amount_cents ELSE 0 END), 0) AS income_cents,
        COALESCE(SUM(CASE WHEN t.type = 'EXPENSE' THEN t.amount_cents ELSE 0 END), 0) AS expense_cents,
        COALESCE(SUM(CASE WHEN t.type = 'INCOME' THEN t.commission_cents ELSE 0 END), 0) AS commission_cents,
        COUNT(CASE WHEN t.type = 'INCOME' THEN 1 END) AS count
       FROM transactions t
       JOIN shops s ON s.id = t.shop_id
       WHERE ${whereSql}
       GROUP BY s.id
       ORDER BY income_cents DESC`
    )
    .all(...params);

  const commissions = db
    .prepare(
      `SELECT
        u.id AS barber_id, u.name AS barber_name, u.avatar_color, u.commission_rate,
        COUNT(t.id) AS services_count,
        COALESCE(SUM(t.amount_cents), 0) AS revenue_cents,
        COALESCE(SUM(t.commission_cents), 0) AS total_commission_cents,
        COALESCE(SUM(CASE WHEN t.commission_paid = 0 THEN t.commission_cents ELSE 0 END), 0) AS pending_commission_cents,
        COALESCE(SUM(CASE WHEN t.commission_paid = 1 THEN t.commission_cents ELSE 0 END), 0) AS paid_commission_cents
       FROM transactions t
       JOIN users u ON u.id = t.barber_id
       WHERE t.type = 'INCOME' AND ${whereSql}
       GROUP BY u.id
       ORDER BY total_commission_cents DESC`
    )
    .all(...params);

  const transactions = db
    .prepare(
      `SELECT t.*, s.name AS shop_name, u.name AS barber_name
       FROM transactions t
       JOIN shops s ON s.id = t.shop_id
       LEFT JOIN users u ON u.id = t.barber_id
       WHERE ${whereSql}
       ORDER BY t.occurred_at DESC LIMIT 200`
    )
    .all(...params);

  res.json({
    totals: {
      ...totals,
      net_profit_cents:
        (totals.gross_income_cents || 0) - (totals.expenses_cents || 0) - (totals.total_commissions_cents || 0),
      avg_ticket_cents:
        totals.sales_count > 0 ? Math.round((totals.gross_income_cents || 0) / totals.sales_count) : 0,
    },
    byShop,
    commissions,
    transactions,
  });
});

const trxSchema = z.object({
  shop_id: z.string().min(1),
  type: z.enum(['INCOME', 'EXPENSE']),
  category: z.string().min(2),
  description: z.string().min(2),
  amount_cents: z.number().int().min(1),
  payment_method: z.enum(['PIX', 'CASH', 'CREDIT', 'DEBIT', 'OTHER']).default('PIX'),
  barber_id: z.string().nullable().optional(),
  occurred_at: z.string().optional(),
});

financeRouter.post('/transactions', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const parsed = trxSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do lançamento inválidos' });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  const id = newId('trx');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO transactions (id, shop_id, barber_id, type, category, description, amount_cents, commission_cents, commission_paid, payment_method, occurred_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`
  ).run(
    id,
    d.shop_id,
    d.barber_id || null,
    d.type,
    d.category,
    d.description.trim(),
    d.amount_cents,
    d.payment_method,
    d.occurred_at || toLocalIso(new Date()),
    now
  );

  res.status(201).json(db.prepare('SELECT * FROM transactions WHERE id = ?').get(id));
});

financeRouter.post('/commissions/pay', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const schema = z.object({
    barber_id: z.string().min(1),
    shop_id: z.string().optional(),
    payment_method: z.enum(['PIX', 'CASH', 'CREDIT', 'DEBIT', 'OTHER']).default('PIX'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe o barbeiro para liquidar comissão.' });
    return;
  }

  const db = getDb();
  const { barber_id, shop_id, payment_method } = parsed.data;

  const where = ['type = \'INCOME\'', 'barber_id = ?', 'commission_paid = 0', 'commission_cents > 0'];
  const params: string[] = [barber_id];
  if (shop_id && shop_id !== 'ALL') {
    where.push('shop_id = ?');
    params.push(shop_id);
  }

  const pending = db
    .prepare(`SELECT COALESCE(SUM(commission_cents), 0) AS total, MIN(shop_id) AS first_shop FROM transactions WHERE ${where.join(' AND ')}`)
    .get(...params) as { total: number; first_shop: string | null };

  if (!pending.total || pending.total <= 0) {
    res.status(400).json({ error: 'Não há comissões pendentes para este profissional.' });
    return;
  }

  const barber = db.prepare('SELECT name FROM users WHERE id = ?').get(barber_id) as { name: string } | undefined;
  db.prepare(`UPDATE transactions SET commission_paid = 1 WHERE ${where.join(' AND ')}`).run(...params);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO transactions (id, shop_id, barber_id, type, category, description, amount_cents, commission_cents, commission_paid, payment_method, occurred_at, created_at)
     VALUES (?, ?, ?, 'COMMISSION_PAYOUT', 'Comissão', ?, ?, 0, 1, ?, ?, ?)`
  ).run(
    newId('trx'),
    shop_id && shop_id !== 'ALL' ? shop_id : pending.first_shop!,
    barber_id,
    `Repasse de comissão — ${barber?.name || 'Barbeiro'}`,
    pending.total,
    payment_method,
    toLocalIso(new Date()),
    now
  );

  res.json({ ok: true, paidCents: pending.total });
});

financeRouter.get('/export.csv', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT t.occurred_at, s.name AS shop_name, t.type, t.category, t.description, t.payment_method, t.amount_cents, t.commission_cents, COALESCE(u.name, '') AS barber_name
       FROM transactions t
       JOIN shops s ON s.id = t.shop_id
       LEFT JOIN users u ON u.id = t.barber_id
       ORDER BY t.occurred_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const header = 'Data,Loja,Tipo,Categoria,Descricao,Pagamento,Valor_BRL,Comissao_BRL,Barbeiro';
  const lines = rows.map((r) =>
    [
      r.occurred_at,
      `"${String(r.shop_name).replace(/"/g, '""')}"`,
      r.type,
      `"${String(r.category).replace(/"/g, '""')}"`,
      `"${String(r.description).replace(/"/g, '""')}"`,
      r.payment_method,
      (Number(r.amount_cents) / 100).toFixed(2),
      (Number(r.commission_cents) / 100).toFixed(2),
      `"${String(r.barber_name).replace(/"/g, '""')}"`,
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="financeiro-drrock.csv"');
  res.send('\uFEFF' + [header, ...lines].join('\r\n'));
});
