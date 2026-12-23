import { Router } from 'express';
import QRCode from 'qrcode';
import { getDb, getSetting } from '../db/connection.js';
import { requireAuth, type AuthedRequest } from '../utils/auth.js';
import { generateIcsFeed, type ICalAppointment } from '../services/ical.js';
import { tunnelManager } from '../services/tunnel.js';

export const calendarPublicRouter = Router();
export const calendarApiRouter = Router();

const BASE_APPT_SELECT = `
  SELECT
    a.id, a.service_name, a.start_time, a.end_time, a.price_cents, a.status,
    a.cancel_reason, a.notes, a.public_token, a.updated_at,
    s.name AS shop_name, s.address AS shop_address,
    u.name AS barber_name,
    c.name AS customer_name, c.phone AS customer_phone
  FROM appointments a
  JOIN shops s ON s.id = a.shop_id
  JOIN users u ON u.id = a.barber_id
  JOIN customers c ON c.id = a.customer_id
`;

function sendIcs(res: import('express').Response, filename: string, content: string): void {
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-cache, max-age=300');
  res.send(content);
}

// Barber personal live feed (syncs directly to barber's phone Google/Apple Calendar!)
calendarPublicRouter.get('/barber/:token.ics', (req, res) => {
  const db = getDb();
  const barber = db.prepare('SELECT id, name FROM users WHERE ical_token = ? AND active = 1').get(String(req.params.token)) as
    | { id: string; name: string }
    | undefined;
  if (!barber) {
    res.status(404).send('Feed não encontrado');
    return;
  }

  const shopId = typeof req.query.shopId === 'string' ? req.query.shopId : '';
  const appts = shopId
    ? (db
        .prepare(`${BASE_APPT_SELECT} WHERE a.barber_id = ? AND a.shop_id = ? ORDER BY a.start_time DESC LIMIT 300`)
        .all(barber.id, shopId) as unknown as ICalAppointment[])
    : (db
        .prepare(`${BASE_APPT_SELECT} WHERE a.barber_id = ? ORDER BY a.start_time DESC LIMIT 300`)
        .all(barber.id) as unknown as ICalAppointment[]);

  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const ics = generateIcsFeed({
    calendarName: `${businessName} — ${barber.name}`,
    appointments: appts,
    includeShopPrefix: true,
  });
  sendIcs(res, `agenda-${barber.name.toLowerCase().replace(/\s+/g, '-')}.ics`, ics);
});

// Shop live feed
calendarPublicRouter.get('/shop/:token.ics', (req, res) => {
  const db = getDb();
  const shop = db.prepare('SELECT id, name FROM shops WHERE ical_token = ? AND active = 1').get(String(req.params.token)) as
    | { id: string; name: string }
    | undefined;
  if (!shop) {
    res.status(404).send('Feed da loja não encontrado');
    return;
  }

  const appts = db
    .prepare(`${BASE_APPT_SELECT} WHERE a.shop_id = ? ORDER BY a.start_time DESC LIMIT 400`)
    .all(shop.id) as unknown as ICalAppointment[];

  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const ics = generateIcsFeed({
    calendarName: `${businessName} — ${shop.name}`,
    appointments: appts,
    includeShopPrefix: false,
  });
  sendIcs(res, `agenda-${shop.name.toLowerCase().replace(/\s+/g, '-')}.ics`, ics);
});

// Owner all-shops consolidated live feed
calendarPublicRouter.get('/all/:token.ics', (req, res) => {
  const db = getDb();
  const expected = getSetting(db, 'global_ical_token', '');
  if (!expected || req.params.token !== expected) {
    res.status(404).send('Feed global não encontrado');
    return;
  }

  const appts = db
    .prepare(`${BASE_APPT_SELECT} ORDER BY a.start_time DESC LIMIT 500`)
    .all() as unknown as ICalAppointment[];

  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const ics = generateIcsFeed({
    calendarName: `${businessName} — Todas as Unidades`,
    appointments: appts,
    includeShopPrefix: true,
  });
  sendIcs(res, 'agenda-todas-lojas.ics', ics);
});

// Single appointment .ics download (for customers from WhatsApp link!)
calendarPublicRouter.get('/event/:publicToken.ics', (req, res) => {
  const db = getDb();
  const apt = db
    .prepare(`${BASE_APPT_SELECT} WHERE a.public_token = ?`)
    .get(String(req.params.publicToken)) as unknown as ICalAppointment | undefined;

  if (!apt) {
    res.status(404).send('Agendamento não encontrado');
    return;
  }
  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const ics = generateIcsFeed({
    calendarName: businessName,
    appointments: [apt],
    includeShopPrefix: true,
  });
  sendIcs(res, `agendamento-${apt.id}.ics`, ics);
});

// Authenticated endpoint to retrieve all ready-to-subscribe calendar URLs + QR Codes
calendarApiRouter.use(requireAuth);

calendarApiRouter.get('/links', async (req: AuthedRequest, res) => {
  const db = getDb();
  const base = tunnelManager.getActivePublicBaseUrl();
  const toWebcal = (url: string) => url.replace(/^https?:\/\//i, 'webcal://');
  const toGoogleSub = (url: string) =>
    `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(toWebcal(url))}`;

  const me = db.prepare('SELECT id, name, ical_token FROM users WHERE id = ?').get(req.user!.id) as {
    id: string;
    name: string;
    ical_token: string;
  };
  const myUrl = `${base}/ical/barber/${me.ical_token}.ics`;

  const response: Record<string, unknown> = {
    baseUrl: base,
    myFeed: {
      label: `Minha Agenda (${me.name})`,
      httpsUrl: myUrl,
      webcalUrl: toWebcal(myUrl),
      googleSubUrl: toGoogleSub(myUrl),
      qrDataUrl: await QRCode.toDataURL(myUrl, { width: 220, margin: 1 }),
    },
  };

  if (req.user!.role === 'ADMIN' || req.user!.role === 'MANAGER') {
    const shops = db.prepare('SELECT id, name, color, ical_token FROM shops WHERE active = 1 ORDER BY created_at').all() as Array<{
      id: string;
      name: string;
      color: string;
      ical_token: string;
    }>;
    const barbers = db.prepare('SELECT id, name, role, avatar_color, ical_token FROM users WHERE active = 1 ORDER BY name').all() as Array<{
      id: string;
      name: string;
      role: string;
      avatar_color: string;
      ical_token: string;
    }>;

    const globalToken = getSetting(db, 'global_ical_token', '');
    const globalUrl = `${base}/ical/all/${globalToken}.ics`;

    if (req.user!.role === 'ADMIN') {
      response.globalFeed = {
        label: 'Todas as Unidades (Consolidado)',
        httpsUrl: globalUrl,
        webcalUrl: toWebcal(globalUrl),
        googleSubUrl: toGoogleSub(globalUrl),
      };
    }

    response.shopFeeds = shops
      .filter((s) => req.user!.role === 'ADMIN' || req.user!.shopIds.includes(s.id))
      .map((s) => {
        const u = `${base}/ical/shop/${s.ical_token}.ics`;
        return {
          id: s.id,
          name: s.name,
          color: s.color,
          httpsUrl: u,
          webcalUrl: toWebcal(u),
          googleSubUrl: toGoogleSub(u),
        };
      });

    response.barberFeeds = barbers.map((b) => {
      const u = `${base}/ical/barber/${b.ical_token}.ics`;
      return {
        id: b.id,
        name: b.name,
        role: b.role,
        avatar_color: b.avatar_color,
        httpsUrl: u,
        webcalUrl: toWebcal(u),
        googleSubUrl: toGoogleSub(u),
      };
    });
  }

  res.json(response);
});
