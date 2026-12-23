import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createServerApp } from './app.js';
import { closeDatabase } from './db/connection.js';

let app: Express;
let adminToken = '';
let barber2Token = '';
let shop1Id = '';
let shop2Id = '';
let barber2Id = '';
let serviceId = '';

describe('Barbearia Dr. Rock v2.0 — E2E API Suite', () => {
  beforeAll(() => {
    app = createServerApp({
      dbPath: ':memory:',
      dataDir: process.cwd(),
      port: 3999,
    });
  });

  afterAll(() => {
    closeDatabase();
  });

  it('1. Setup Wizard initializes multi-shop barbershop with demo data', async () => {
    const statusBefore = await request(app).get('/api/setup/status');
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.setupCompleted).toBe(false);

    const init = await request(app).post('/api/setup/init').send({
      businessName: 'Barbearia Dr. Rock',
      ownerName: 'José Admin',
      ownerEmail: 'admin@drrock.test',
      ownerPassword: 'password123',
      ownerPhone: '11999990000',
      shopName: 'Unidade Centro',
      shopAddress: 'Rua Augusta, 100',
      loadDemo: true,
    });
    expect(init.status).toBe(201);
    expect(init.body.token).toBeTruthy();
    adminToken = init.body.token;
    shop1Id = init.body.shopId;

    const statusAfter = await request(app).get('/api/setup/status');
    expect(statusAfter.body.setupCompleted).toBe(true);
    expect(statusAfter.body.shopCount).toBe(2);
  });

  it('2. Multi-shop isolation & RBAC (Admin sees all shops; Barber 2 sees only their appointments)', async () => {
    const shopsRes = await request(app).get('/api/shops').set('Authorization', `Bearer ${adminToken}`);
    expect(shopsRes.status).toBe(200);
    expect(shopsRes.body.length).toBe(2);
    const shop2 = shopsRes.body.find((s: { id: string }) => s.id !== shop1Id);
    shop2Id = shop2.id;

    // Login as Barber 2 (assigned only to Shop 2 in demo data)
    const loginB2 = await request(app).post('/api/auth/login').send({
      email: 'rafael@drrock.local',
      password: 'barbeiro123',
    });
    expect(loginB2.status).toBe(200);
    barber2Token = loginB2.body.token;
    barber2Id = loginB2.body.user.id;
    expect(loginB2.body.user.role).toBe('BARBER');
    expect(loginB2.body.user.shopIds).toEqual([shop2Id]);

    // Admin sees appointments across BOTH shops
    const adminAppts = await request(app).get('/api/appointments').set('Authorization', `Bearer ${adminToken}`);
    expect(adminAppts.body.length).toBeGreaterThanOrEqual(4);

    // Barber 2 sees ONLY their own appointments (in Shop 2)
    const b2Appts = await request(app).get('/api/appointments').set('Authorization', `Bearer ${barber2Token}`);
    expect(b2Appts.status).toBe(200);
    expect(b2Appts.body.length).toBeGreaterThanOrEqual(1);
    for (const a of b2Appts.body) {
      expect(a.barber_id).toBe(barber2Id);
      expect(a.shop_id).toBe(shop2Id);
    }
  });

  it('3. Public booking -> WhatsApp confirmation + Barber notification + Conflict prevention', async () => {
    const info = await request(app).get('/api/public/info');
    expect(info.status).toBe(200);
    serviceId = info.body.services[0].id;

    const bookPayload = {
      shop_id: shop2Id,
      barber_id: barber2Id,
      service_id: serviceId,
      start_time: '2026-12-28T10:00:00',
      customer_name: 'Cliente Teste Rock',
      customer_phone: '11988887777',
      notes: 'Navalhado',
    };

    const booked = await request(app).post('/api/public/book').send(bookPayload);
    expect(booked.status).toBe(201);
    expect(booked.body.publicToken).toBeTruthy();

    // Double booking same barber & time must return 409 Conflict
    const conflict = await request(app).post('/api/public/book').send(bookPayload);
    expect(conflict.status).toBe(409);

    // Check Barber 2 received in-app notification for Shop 2
    const notifs = await request(app).get('/api/notifications').set('Authorization', `Bearer ${barber2Token}`);
    expect(notifs.body.some((n: { type: string; title: string }) => n.type === 'NEW_BOOKING' && n.title.includes('Unidade Shopping'))).toBe(true);

    // Check WhatsApp logs recorded structured customer confirmation (with self-service link) & barber alert
    const waLogs = await request(app).get('/api/whatsapp/logs').set('Authorization', `Bearer ${adminToken}`);
    const confirmLog = waLogs.body.find((l: { event_type: string }) => l.event_type === 'CONFIRMATION');
    expect(confirmLog).toBeTruthy();
    expect(confirmLog.message_text).toContain(`/a/${booked.body.publicToken}`);
    expect(confirmLog.message_text).toContain('Unidade Shopping');

    // Test Client Self-Service Portal: view -> reschedule -> cancel with reason
    const token = booked.body.publicToken;
    const view = await request(app).get(`/api/public/appointment/${token}`);
    expect(view.status).toBe(200);
    expect(view.body.appointment.customer_name).toBe('Cliente Teste Rock');
    expect(view.body.googleCalendarUrl).toContain('calendar.google.com');

    // Reschedule to 11:00
    const resched = await request(app).post(`/api/public/appointment/${token}/reschedule`).send({
      start_time: '2026-12-28T11:00:00',
    });
    expect(resched.status).toBe(200);
    expect(resched.body.start_time).toBe('2026-12-28T11:00:00');

    // Cancel with reason -> notifies barber with exact reason!
    const cancel = await request(app).post(`/api/public/appointment/${token}/cancel`).send({
      reason: 'Imprevisto no trabalho',
    });
    expect(cancel.status).toBe(200);

    const notifsAfter = await request(app).get('/api/notifications').set('Authorization', `Bearer ${barber2Token}`);
    const cancelNotif = notifsAfter.body.find((n: { type: string }) => n.type === 'CANCELLED');
    expect(cancelNotif).toBeTruthy();
    expect(cancelNotif.message).toContain('Imprevisto no trabalho');

    const waLogsAfter = await request(app).get('/api/whatsapp/logs').set('Authorization', `Bearer ${adminToken}`);
    const barberCancelWa = waLogsAfter.body.find((l: { event_type: string }) => l.event_type === 'BARBER_CANCEL');
    expect(barberCancelWa).toBeTruthy();
    expect(barberCancelWa.message_text).toContain('Imprevisto no trabalho');
  });

  it('4. Calendar iCal (.ics) feeds work for Barber, Shop, Global and Single Event', async () => {
    const linksRes = await request(app).get('/api/calendar/links').set('Authorization', `Bearer ${adminToken}`);
    expect(linksRes.status).toBe(200);
    expect(linksRes.body.globalFeed.httpsUrl).toContain('/ical/all/');
    expect(linksRes.body.barberFeeds.length).toBeGreaterThanOrEqual(3);

    const barberFeedPath = new URL(linksRes.body.barberFeeds[0].httpsUrl).pathname;
    const icsRes = await request(app).get(barberFeedPath);
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers['content-type']).toContain('text/calendar');
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('BEGIN:VEVENT');
  });

  it('5. Checkout records revenue + barber commission + commission payout + product sale', async () => {
    // Create and complete an appointment
    const created = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        shop_id: shop2Id,
        barber_id: barber2Id,
        service_id: serviceId,
        start_time: '2026-12-29T14:00:00',
        customer_name: 'Cliente Financeiro',
        customer_phone: '11977779999',
        send_whatsapp: false,
      });
    expect(created.status).toBe(201);

    const done = await request(app)
      .patch(`/api/appointments/${created.body.appointment.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED', payment_method: 'PIX' });
    expect(done.status).toBe(200);
    expect(done.body.paid).toBe(1);

    const fin = await request(app).get('/api/finance/summary').set('Authorization', `Bearer ${adminToken}`);
    expect(fin.status).toBe(200);
    expect(fin.body.totals.gross_income_cents).toBeGreaterThan(0);

    const b2Comm = fin.body.commissions.find((c: { barber_id: string }) => c.barber_id === barber2Id);
    expect(b2Comm.pending_commission_cents).toBeGreaterThan(0);

    // Pay barber 2 commission
    const pay = await request(app)
      .post('/api/finance/commissions/pay')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ barber_id: barber2Id, payment_method: 'PIX' });
    expect(pay.status).toBe(200);
    expect(pay.body.paidCents).toBe(b2Comm.pending_commission_cents);

    // Sell a product and check stock decrement
    const prods = await request(app).get('/api/catalog/products').set('Authorization', `Bearer ${adminToken}`);
    const firstProd = prods.body[0];
    const sale = await request(app)
      .post(`/api/catalog/products/${firstProd.id}/sell`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ shop_id: shop1Id, quantity: 2, payment_method: 'CREDIT' });
    expect(sale.status).toBe(201);
    expect(sale.body.remainingStock).toBe(firstProd.stock_qty - 2);

    // CSV export works
    const csv = await request(app).get('/api/finance/export.csv').set('Authorization', `Bearer ${adminToken}`);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Data,Loja,Tipo,Categoria');
  });
});
