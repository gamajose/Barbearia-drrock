import { Router } from 'express';
import { z } from 'zod';
import { getDb, getSetting } from '../db/connection.js';
import { runInitialSetup } from '../db/seed.js';
import { loadAuthUser, signToken } from '../utils/auth.js';

export const setupRouter = Router();

setupRouter.get('/status', (_req, res) => {
  const db = getDb();
  const setupCompleted = getSetting(db, 'setup_completed', 'false') === 'true';
  const businessName = getSetting(db, 'business_name', 'Barbearia Dr. Rock');
  const userCount = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  const shopCount = (db.prepare('SELECT COUNT(*) AS c FROM shops WHERE active = 1').get() as { c: number }).c;

  res.json({
    setupCompleted: setupCompleted && userCount > 0,
    businessName,
    shopCount,
    version: '2.0.0',
  });
});

const initSchema = z.object({
  businessName: z.string().min(2),
  ownerName: z.string().min(2),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(6),
  ownerPhone: z.string().optional().default(''),
  shopName: z.string().min(2),
  shopAddress: z.string().optional().default(''),
  shopPhone: z.string().optional().default(''),
  loadDemo: z.boolean().optional().default(true),
});

setupRouter.post('/init', (req, res) => {
  const db = getDb();
  const existingUsers = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  if (existingUsers > 0 && getSetting(db, 'setup_completed', 'false') === 'true') {
    res.status(409).json({ error: 'Sistema já configurado.' });
    return;
  }

  const parsed = initSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos no cadastro inicial', details: parsed.error.flatten() });
    return;
  }

  const { ownerId, shopId } = runInitialSetup(db, parsed.data);
  const user = loadAuthUser(ownerId);
  const token = signToken(ownerId, 'ADMIN');

  res.status(201).json({
    token,
    user,
    shopId,
    businessName: parsed.data.businessName,
  });
});
