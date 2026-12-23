import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, requireRoles, type AuthedRequest } from '../utils/auth.js';
import { newId } from '../utils/crypto.js';
import { toLocalIso } from '../utils/time.js';

export const catalogRouter = Router();
catalogRouter.use(requireAuth);

// --- SERVICES & COMBOS ---
catalogRouter.get('/services', (req, res) => {
  const db = getDb();
  const shopId = typeof req.query.shopId === 'string' ? req.query.shopId : '';
  const rows = shopId
    ? db
        .prepare(
          `SELECT * FROM services WHERE active = 1 AND (shop_id IS NULL OR shop_id = ?) ORDER BY is_combo DESC, category, name`
        )
        .all(shopId)
    : db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY is_combo DESC, category, name').all();
  res.json(rows);
});

const serviceSchema = z.object({
  shop_id: z.string().nullable().optional(),
  name: z.string().min(2),
  description: z.string().optional().default(''),
  category: z.string().optional().default('Corte'),
  is_combo: z.boolean().optional().default(false),
  duration_min: z.number().int().min(5).max(480),
  price_cents: z.number().int().min(0),
  commission_rate: z.number().min(0).max(100).nullable().optional(),
});

catalogRouter.post('/services', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const parsed = serviceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do serviço inválidos', details: parsed.error.flatten() });
    return;
  }
  const db = getDb();
  const id = newId('srv');
  const d = parsed.data;
  db.prepare(
    `INSERT INTO services (id, shop_id, name, description, category, is_combo, duration_min, price_cents, commission_rate, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    d.shop_id || null,
    d.name.trim(),
    d.description,
    d.category,
    d.is_combo ? 1 : 0,
    d.duration_min,
    d.price_cents,
    d.commission_rate ?? null,
    new Date().toISOString()
  );
  res.status(201).json(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
});

catalogRouter.put('/services/:id', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const id = String(req.params.id);
  const parsed = serviceSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos' });
    return;
  }
  const db = getDb();
  const cur = db.prepare('SELECT * FROM services WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
  if (!cur) {
    res.status(404).json({ error: 'Serviço não encontrado' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE services SET shop_id = ?, name = ?, description = ?, category = ?, is_combo = ?, duration_min = ?, price_cents = ?, commission_rate = ?
     WHERE id = ?`
  ).run(
    d.shop_id !== undefined ? d.shop_id : cur.shop_id,
    d.name ?? cur.name,
    d.description ?? cur.description,
    d.category ?? cur.category,
    d.is_combo !== undefined ? (d.is_combo ? 1 : 0) : cur.is_combo,
    d.duration_min ?? cur.duration_min,
    d.price_cents ?? cur.price_cents,
    d.commission_rate !== undefined ? d.commission_rate : cur.commission_rate,
    id
  );
  res.json(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
});

catalogRouter.delete('/services/:id', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  getDb().prepare('UPDATE services SET active = 0 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

// --- PRODUCTS & STOCK ---
catalogRouter.get('/products', (req, res) => {
  const db = getDb();
  const shopId = typeof req.query.shopId === 'string' ? req.query.shopId : '';
  const rows = shopId
    ? db
        .prepare('SELECT * FROM products WHERE active = 1 AND (shop_id IS NULL OR shop_id = ?) ORDER BY name')
        .all(shopId)
    : db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY name').all();
  res.json(rows);
});

const productSchema = z.object({
  shop_id: z.string().nullable().optional(),
  name: z.string().min(2),
  brand: z.string().optional().default(''),
  sku: z.string().optional().default(''),
  price_cents: z.number().int().min(0),
  cost_cents: z.number().int().min(0).optional().default(0),
  stock_qty: z.number().int().min(0).optional().default(0),
  min_stock: z.number().int().min(0).optional().default(3),
  commission_rate: z.number().min(0).max(100).optional().default(10),
});

catalogRouter.post('/products', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados do produto inválidos' });
    return;
  }
  const db = getDb();
  const id = newId('prd');
  const d = parsed.data;
  db.prepare(
    `INSERT INTO products (id, shop_id, name, brand, sku, price_cents, cost_cents, stock_qty, min_stock, commission_rate, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    d.shop_id || null,
    d.name.trim(),
    d.brand,
    d.sku,
    d.price_cents,
    d.cost_cents,
    d.stock_qty,
    d.min_stock,
    d.commission_rate,
    new Date().toISOString()
  );
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
});

catalogRouter.put('/products/:id', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  const id = String(req.params.id);
  const parsed = productSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos' });
    return;
  }
  const db = getDb();
  const cur = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
  if (!cur) {
    res.status(404).json({ error: 'Produto não encontrado' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE products SET shop_id = ?, name = ?, brand = ?, sku = ?, price_cents = ?, cost_cents = ?, stock_qty = ?, min_stock = ?, commission_rate = ?
     WHERE id = ?`
  ).run(
    d.shop_id !== undefined ? d.shop_id : cur.shop_id,
    d.name ?? cur.name,
    d.brand ?? cur.brand,
    d.sku ?? cur.sku,
    d.price_cents ?? cur.price_cents,
    d.cost_cents ?? cur.cost_cents,
    d.stock_qty ?? cur.stock_qty,
    d.min_stock ?? cur.min_stock,
    d.commission_rate ?? cur.commission_rate,
    id
  );
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
});

catalogRouter.delete('/products/:id', requireRoles('ADMIN', 'MANAGER'), (req, res) => {
  getDb().prepare('UPDATE products SET active = 0 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

// Quick product sale -> decrements stock + registers INCOME + barber commission
catalogRouter.post('/products/:id/sell', (req: AuthedRequest, res) => {
  const schema = z.object({
    shop_id: z.string().min(1),
    quantity: z.number().int().min(1).default(1),
    barber_id: z.string().nullable().optional(),
    customer_id: z.string().nullable().optional(),
    payment_method: z.enum(['PIX', 'CASH', 'CREDIT', 'DEBIT', 'OTHER']).default('PIX'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados da venda inválidos' });
    return;
  }

  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(String(req.params.id)) as
    | { id: string; name: string; price_cents: number; stock_qty: number; commission_rate: number }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Produto não encontrado' });
    return;
  }
  if (product.stock_qty < parsed.data.quantity) {
    res.status(400).json({ error: 'Estoque insuficiente para esta venda.' });
    return;
  }

  const totalCents = product.price_cents * parsed.data.quantity;
  const barberId = parsed.data.barber_id || req.user!.id;
  const commissionCents = Math.round(totalCents * ((product.commission_rate || 0) / 100));
  const now = new Date().toISOString();

  db.prepare('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?').run(parsed.data.quantity, product.id);
  const trxId = newId('trx');
  db.prepare(
    `INSERT INTO transactions (id, shop_id, barber_id, customer_id, product_id, type, category, description, amount_cents, commission_cents, commission_paid, payment_method, occurred_at, created_at)
     VALUES (?, ?, ?, ?, ?, 'INCOME', 'Produto', ?, ?, ?, 0, ?, ?, ?)`
  ).run(
    trxId,
    parsed.data.shop_id,
    barberId,
    parsed.data.customer_id || null,
    product.id,
    `${parsed.data.quantity}x ${product.name}`,
    totalCents,
    commissionCents,
    parsed.data.payment_method,
    toLocalIso(new Date()),
    now
  );

  res.status(201).json({ transactionId: trxId, totalCents, remainingStock: product.stock_qty - parsed.data.quantity });
});
