import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { requireAuth, requireRoles } from '../utils/auth.js';
import { whatsappService } from '../services/whatsapp.js';

export const whatsappRouter = Router();
whatsappRouter.use(requireAuth);

whatsappRouter.get('/status', (_req, res) => {
  res.json(whatsappService.getStatus());
});

whatsappRouter.post('/connect', requireRoles('ADMIN', 'MANAGER'), async (_req, res) => {
  const status = await whatsappService.connectBaileys();
  res.json(status);
});

whatsappRouter.post('/disconnect', requireRoles('ADMIN', 'MANAGER'), async (req, res) => {
  const clearSession = Boolean(req.body?.clearSession);
  await whatsappService.disconnect(clearSession);
  res.json(whatsappService.getStatus());
});

whatsappRouter.put('/config', requireRoles('ADMIN'), (req, res) => {
  const schema = z.object({
    mode: z.enum(['baileys', 'evolution', 'manual']).optional(),
    evolutionUrl: z.string().optional(),
    evolutionApiKey: z.string().optional(),
    evolutionInstance: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Configuração inválida' });
    return;
  }
  const status = whatsappService.updateConfig(parsed.data);
  res.json(status);
});

whatsappRouter.post('/test', requireRoles('ADMIN', 'MANAGER'), async (req, res) => {
  const schema = z.object({
    phone: z.string().min(8),
    message: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Informe um número de WhatsApp válido.' });
    return;
  }
  const result = await whatsappService.sendText({
    phone: parsed.data.phone,
    message:
      parsed.data.message ||
      '✅ *Teste Barbearia Dr. Rock v2.0*\nSeu WhatsApp automático está funcionando perfeitamente! 💈🤘',
    recipientRole: 'BARBER',
    eventType: 'TEST',
  });
  res.json(result);
});

whatsappRouter.get('/logs', requireRoles('ADMIN', 'MANAGER'), (_req, res) => {
  const logs = getDb()
    .prepare('SELECT * FROM whatsapp_logs ORDER BY created_at DESC LIMIT 60')
    .all();
  res.json(logs);
});
