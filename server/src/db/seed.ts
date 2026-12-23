import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_OPENING_HOURS } from './schema.js';
import { setSetting } from './connection.js';
import { hashPassword } from '../utils/auth.js';
import { newId, randomToken, slugify, normalizePhone } from '../utils/crypto.js';
import { addMinutesToLocalIso, pad2, todayDateStr } from '../utils/time.js';

export interface SetupPayload {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  ownerPhone: string;
  shopName: string;
  shopAddress?: string;
  shopPhone?: string;
  loadDemo?: boolean;
}

export function runInitialSetup(db: DatabaseSync, payload: SetupPayload): {
  ownerId: string;
  shopId: string;
} {
  const now = new Date().toISOString();
  const ownerId = newId('usr');
  const shop1Id = newId('shp');

  setSetting(db, 'business_name', payload.businessName.trim() || 'Barbearia Dr. Rock');

  db.prepare(
    `INSERT INTO shops (id, name, slug, phone, whatsapp, address, city, color, opening_hours, ical_token, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    shop1Id,
    payload.shopName.trim() || 'Unidade Matriz',
    slugify(payload.shopName || 'unidade-matriz'),
    payload.shopPhone || payload.ownerPhone || '',
    normalizePhone(payload.shopPhone || payload.ownerPhone || ''),
    payload.shopAddress || '',
    '',
    '#f59e0b',
    JSON.stringify(DEFAULT_OPENING_HOURS),
    randomToken(20),
    now
  );

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, phone, role, avatar_color, commission_rate, specialty, ical_token, work_schedule, active, created_at)
     VALUES (?, ?, ?, ?, ?, 'ADMIN', '#f59e0b', 100, 'Master Barber & Fundador', ?, ?, 1, ?)`
  ).run(
    ownerId,
    payload.ownerName.trim(),
    payload.ownerEmail.trim().toLowerCase(),
    hashPassword(payload.ownerPassword),
    normalizePhone(payload.ownerPhone || ''),
    randomToken(20),
    JSON.stringify(DEFAULT_OPENING_HOURS),
    now
  );

  db.prepare('INSERT INTO user_shops (user_id, shop_id) VALUES (?, ?)').run(ownerId, shop1Id);

  // Seed essential default barbershop services
  const defaultServices = [
    { name: 'Corte Degradê / Navalhado', category: 'Corte', isCombo: 0, duration: 40, price: 5500, desc: 'Corte moderno com acabamento na navalha e finalização' },
    { name: 'Corte Social / Clássico', category: 'Corte', isCombo: 0, duration: 30, price: 4500, desc: 'Corte clássico na tesoura e máquina' },
    { name: 'Barba Terapia (Toalha Quente)', category: 'Barba', isCombo: 0, duration: 30, price: 4000, desc: 'Modelagem com toalha quente, óleo essencial e balm' },
    { name: 'Combo Dr. Rock (Corte + Barba)', category: 'Combo', isCombo: 1, duration: 60, price: 8500, desc: 'Nosso combo assinatura: corte completo + barba terapia' },
    { name: 'Combo VIP (Corte + Barba + Sobrancelha)', category: 'Combo', isCombo: 1, duration: 75, price: 9900, desc: 'Experiência completa com hidratação e acabamento' },
    { name: 'Sobrancelha na Navalha', category: 'Tratamento', isCombo: 0, duration: 15, price: 2000, desc: 'Design limpo e natural' },
  ];

  const svcIds: string[] = [];
  const svcStmt = db.prepare(
    `INSERT INTO services (id, shop_id, name, description, category, is_combo, duration_min, price_cents, active, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  for (const s of defaultServices) {
    const id = newId('srv');
    svcIds.push(id);
    svcStmt.run(id, s.name, s.desc, s.category, s.isCombo, s.duration, s.price, now);
  }

  // Seed default products
  const defaultProducts = [
    { name: 'Pomada Modeladora Matte Dr. Rock 120g', brand: 'Dr. Rock Lab', sku: 'DR-POM-01', price: 4900, cost: 2200, stock: 18 },
    { name: 'Óleo para Barba Wood & Whisky 30ml', brand: 'Dr. Rock Lab', sku: 'DR-OLE-02', price: 4500, cost: 1900, stock: 12 },
    { name: 'Balm Hidratante Pós-Barba 100ml', brand: 'Dr. Rock Lab', sku: 'DR-BLM-03', price: 3900, cost: 1600, stock: 10 },
    { name: 'Shampoo Mentolado 3 em 1 250ml', brand: 'Dr. Rock Lab', sku: 'DR-SHP-04', price: 4200, cost: 1800, stock: 14 },
  ];
  const prodStmt = db.prepare(
    `INSERT INTO products (id, shop_id, name, brand, sku, price_cents, cost_cents, stock_qty, min_stock, commission_rate, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 3, 10, 1, ?)`
  );
  for (const p of defaultProducts) {
    prodStmt.run(newId('prd'), shop1Id, p.name, p.brand, p.sku, p.price, p.cost, p.stock, now);
  }

  if (payload.loadDemo) {
    seedDemoMultiShopData(db, { ownerId, shop1Id, svcIds, now });
  }

  setSetting(db, 'setup_completed', 'true');
  return { ownerId, shopId: shop1Id };
}

function seedDemoMultiShopData(
  db: DatabaseSync,
  ctx: { ownerId: string; shop1Id: string; svcIds: string[]; now: string }
): void {
  const { ownerId, shop1Id, svcIds, now } = ctx;

  // Create Shop 2 so multi-shop is immediately testable!
  const shop2Id = newId('shp');
  db.prepare(
    `INSERT INTO shops (id, name, slug, phone, whatsapp, address, city, color, opening_hours, ical_token, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    shop2Id,
    'Unidade Shopping',
    'unidade-shopping',
    '(11) 98888-2200',
    '5511988882200',
    'Av. Paulista, 1500 — Piso L2',
    'São Paulo',
    '#38bdf8',
    JSON.stringify(DEFAULT_OPENING_HOURS),
    randomToken(20),
    now
  );
  db.prepare('INSERT INTO user_shops (user_id, shop_id) VALUES (?, ?)').run(ownerId, shop2Id);

  // Create 2 barbers (one in Shop 1, one in Shop 2)
  const barber1Id = newId('usr');
  const barber2Id = newId('usr');
  const defaultPass = hashPassword('barbeiro123');

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, phone, role, avatar_color, commission_rate, specialty, ical_token, work_schedule, active, created_at)
     VALUES (?, ?, ?, ?, ?, 'BARBER', '#10b981', 50, 'Degradê & Freestyle', ?, ?, 1, ?)`
  ).run(barber1Id, 'Lucas Andrade', 'lucas@drrock.local', defaultPass, '5511991112233', randomToken(20), JSON.stringify(DEFAULT_OPENING_HOURS), now);

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, phone, role, avatar_color, commission_rate, specialty, ical_token, work_schedule, active, created_at)
     VALUES (?, ?, ?, ?, ?, 'BARBER', '#38bdf8', 55, 'Barba Terapia & Clássicos', ?, ?, 1, ?)`
  ).run(barber2Id, 'Rafael Costa', 'rafael@drrock.local', defaultPass, '5511994445566', randomToken(20), JSON.stringify(DEFAULT_OPENING_HOURS), now);

  db.prepare('INSERT INTO user_shops (user_id, shop_id) VALUES (?, ?)').run(barber1Id, shop1Id);
  db.prepare('INSERT INTO user_shops (user_id, shop_id) VALUES (?, ?)').run(barber2Id, shop2Id);

  // Demo customers
  const customers = [
    { id: newId('cus'), name: 'Carlos Eduardo', phone: '5511977771111', shop: shop1Id, barber: barber1Id, notes: 'Prefere degradê médio navalhado' },
    { id: newId('cus'), name: 'Bruno Henrique', phone: '5511977772222', shop: shop2Id, barber: barber2Id, notes: 'Sempre pede toalha quente e balm' },
    { id: newId('cus'), name: 'Thiago Martins', phone: '5511977773333', shop: shop1Id, barber: ownerId, notes: 'Cliente VIP — café expresso' },
    { id: newId('cus'), name: 'Felipe Rocha', phone: '5511977774444', shop: shop2Id, barber: barber2Id, notes: 'Gosta de pomada matte' },
  ];
  const custStmt = db.prepare(
    `INSERT INTO customers (id, name, phone, email, birthday, preferred_shop_id, preferred_barber_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, '', '', ?, ?, ?, ?, ?)`
  );
  for (const c of customers) {
    custStmt.run(c.id, c.name, c.phone, c.shop, c.barber, c.notes, now, now);
  }

  // Demo appointments for today (across Shop 1 and Shop 2) + 1 historical inactive customer visit
  const today = todayDateStr();
  const appts = [
    { shop: shop1Id, barber: barber1Id, customer: customers[0].id, svcIdx: 3, name: 'Combo Dr. Rock (Corte + Barba)', dur: 60, price: 8500, hour: 10, min: 0, status: 'COMPLETED', paid: 1, method: 'PIX' },
    { shop: shop1Id, barber: ownerId, customer: customers[2].id, svcIdx: 0, name: 'Corte Degradê / Navalhado', dur: 40, price: 5500, hour: 14, min: 0, status: 'CONFIRMED', paid: 0, method: '' },
    { shop: shop2Id, barber: barber2Id, customer: customers[1].id, svcIdx: 3, name: 'Combo Dr. Rock (Corte + Barba)', dur: 60, price: 8500, hour: 15, min: 0, status: 'CONFIRMED', paid: 0, method: '' },
    { shop: shop2Id, barber: barber2Id, customer: customers[3].id, svcIdx: 2, name: 'Barba Terapia (Toalha Quente)', dur: 30, price: 4000, hour: 16, min: 30, status: 'CONFIRMED', paid: 0, method: '' },
  ];

  const apptStmt = db.prepare(
    `INSERT INTO appointments (id, shop_id, barber_id, customer_id, service_id, service_name, start_time, end_time, duration_min, price_cents, status, public_token, payment_method, paid, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PANEL', ?, ?)`
  );

  for (const a of appts) {
    const id = newId('apt');
    const start = `${today}T${pad2(a.hour)}:${pad2(a.min)}:00`;
    const end = addMinutesToLocalIso(start, a.dur);
    apptStmt.run(
      id, a.shop, a.barber, a.customer, svcIds[a.svcIdx] || null, a.name,
      start, end, a.dur, a.price, a.status, randomToken(16), a.method, a.paid, now, now
    );

    if (a.status === 'COMPLETED') {
      db.prepare(
        `INSERT INTO transactions (id, shop_id, appointment_id, barber_id, customer_id, type, category, description, amount_cents, commission_cents, commission_paid, payment_method, occurred_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'INCOME', 'Serviço', ?, ?, ?, 0, ?, ?, ?)`
      ).run(
        newId('trx'), a.shop, id, a.barber, a.customer,
        `${a.name} — Carlos Eduardo`, a.price, Math.round(a.price * 0.5), a.method, start, now
      );
    }
  }
}
