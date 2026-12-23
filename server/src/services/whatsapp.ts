import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import pino from 'pino';
import { getDb, getSetting, setSetting } from '../db/connection.js';
import { newId, normalizePhone } from '../utils/crypto.js';
import { formatDatePtBr, formatMoneyBrl } from '../utils/time.js';
import { eventBus } from './eventBus.js';
import { tunnelManager } from './tunnel.js';

export type WhatsAppConnectionState = 'disconnected' | 'connecting' | 'qr_ready' | 'connected';

export interface WhatsAppStatus {
  mode: 'baileys' | 'evolution' | 'manual';
  state: WhatsAppConnectionState;
  connectedNumber: string;
  connectedName: string;
  qrDataUrl: string;
  lastError: string;
  evolutionUrl: string;
  evolutionInstance: string;
}

export interface AppointmentMessageContext {
  appointmentId: string;
  publicToken: string;
  businessName: string;
  shopName: string;
  shopAddress: string;
  barberName: string;
  barberPhone: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  startTime: string;
  priceCents: number;
  cancelReason?: string;
  oldStartTime?: string;
}

export function buildWaMeUrl(phone: string, text: string): string {
  const clean = normalizePhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export function buildSelfServiceUrl(publicToken: string): string {
  const base = tunnelManager.getActivePublicBaseUrl();
  return `${base}/a/${publicToken}`;
}

export function buildCustomerConfirmationMessage(ctx: AppointmentMessageContext): string {
  const manageUrl = buildSelfServiceUrl(ctx.publicToken);
  return [
    `✂️ *${ctx.businessName}*`,
    `✅ *Agendamento Confirmado!*`,
    ``,
    `Olá, *${ctx.customerName}*! Seu horário está garantido:`,
    ``,
    `📍 *Unidade:* ${ctx.shopName}`,
    ctx.shopAddress ? `🗺️ *Endereço:* ${ctx.shopAddress}` : null,
    `💈 *Barbeiro:* ${ctx.barberName}`,
    `📋 *Serviço:* ${ctx.serviceName}`,
    `🗓️ *Data e Hora:* ${formatDatePtBr(ctx.startTime)}`,
    `💰 *Valor:* ${formatMoneyBrl(ctx.priceCents)}`,
    ``,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📲 *Precisa cancelar, remarcar ou salvar na agenda?*`,
    `Toque no link abaixo (sem precisar baixar nada):`,
    `${manageUrl}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Te esperamos na barbearia! 🤘`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

export function buildCustomerReminderMessage(ctx: AppointmentMessageContext): string {
  const manageUrl = buildSelfServiceUrl(ctx.publicToken);
  return [
    `⏰ *Lembrete de Horário — ${ctx.businessName}*`,
    ``,
    `Fala, *${ctx.customerName}*! Passando para lembrar do seu horário:`,
    `📍 *Unidade:* ${ctx.shopName}`,
    `💈 *Barbeiro:* ${ctx.barberName}`,
    `📋 *Serviço:* ${ctx.serviceName}`,
    `🗓️ *Quando:* ${formatDatePtBr(ctx.startTime)}`,
    ``,
    `Imprevisto? Cancele (informando o motivo) ou remarque em 1 toque:`,
    `${manageUrl}`,
  ].join('\n');
}

export function buildBarberNewBookingMessage(ctx: AppointmentMessageContext): string {
  return [
    `🔔 *Novo Agendamento — [${ctx.shopName}]*`,
    ``,
    `💈 Olá, *${ctx.barberName}*!`,
    `👤 *Cliente:* ${ctx.customerName} (${ctx.customerPhone})`,
    `📋 *Serviço:* ${ctx.serviceName}`,
    `🗓️ *Data e Hora:* ${formatDatePtBr(ctx.startTime)}`,
    `💰 *Valor:* ${formatMoneyBrl(ctx.priceCents)}`,
    `📍 *Loja:* ${ctx.shopName}`,
  ].join('\n');
}

export function buildBarberCancelMessage(ctx: AppointmentMessageContext): string {
  return [
    `❌ *Agendamento Cancelado — [${ctx.shopName}]*`,
    ``,
    `💈 Olá, *${ctx.barberName}*, o cliente cancelou o horário:`,
    `👤 *Cliente:* ${ctx.customerName}`,
    `📋 *Serviço:* ${ctx.serviceName}`,
    `🗓️ *Horário liberado:* ${formatDatePtBr(ctx.startTime)}`,
    `📍 *Loja:* ${ctx.shopName}`,
    `📝 *Motivo informado:* ${ctx.cancelReason || 'Não informado'}`,
  ].join('\n');
}

export function buildBarberRescheduleMessage(ctx: AppointmentMessageContext): string {
  return [
    `🔄 *Agendamento Remarcado — [${ctx.shopName}]*`,
    ``,
    `💈 Olá, *${ctx.barberName}*, o cliente remarcou o atendimento:`,
    `👤 *Cliente:* ${ctx.customerName}`,
    `📋 *Serviço:* ${ctx.serviceName}`,
    ctx.oldStartTime ? `⏪ *Era:* ${formatDatePtBr(ctx.oldStartTime)}` : null,
    `✅ *Novo horário:* ${formatDatePtBr(ctx.startTime)}`,
    `📍 *Loja:* ${ctx.shopName}`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

class WhatsAppService {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private sock: any = null;
  private state: WhatsAppConnectionState = 'disconnected';
  private qrDataUrl = '';
  private connectedNumber = '';
  private connectedName = '';
  private lastError = '';
  private authDir = '';
  private reconnectTimer: NodeJS.Timeout | null = null;
  private manualDisconnect = false;

  configure(options: { dataDir: string }): void {
    this.authDir = path.join(options.dataDir, 'wa_auth');
  }

  getMode(): 'baileys' | 'evolution' | 'manual' {
    const mode = getSetting(getDb(), 'whatsapp_mode', 'baileys');
    if (mode === 'evolution' || mode === 'manual') return mode;
    return 'baileys';
  }

  getStatus(): WhatsAppStatus {
    const db = getDb();
    return {
      mode: this.getMode(),
      state: this.state,
      connectedNumber: this.connectedNumber,
      connectedName: this.connectedName,
      qrDataUrl: this.qrDataUrl,
      lastError: this.lastError,
      evolutionUrl: getSetting(db, 'evolution_url', ''),
      evolutionInstance: getSetting(db, 'evolution_instance', ''),
    };
  }

  private emitStatus(): void {
    eventBus.broadcast('whatsapp:status', this.getStatus());
  }

  hasSavedSession(): boolean {
    return Boolean(this.authDir && fs.existsSync(path.join(this.authDir, 'creds.json')));
  }

  async connectBaileys(): Promise<WhatsAppStatus> {
    if (this.state === 'connected' || this.state === 'connecting') {
      return this.getStatus();
    }

    this.manualDisconnect = false;
    this.lastError = '';
    this.qrDataUrl = '';
    this.state = 'connecting';
    this.emitStatus();

    try {
      const baileys = await import('@whiskeysockets/baileys');
      const makeWASocket = baileys.default ?? baileys.makeWASocket;
      const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;

      const authDir = this.authDir || path.join(process.cwd(), 'data', 'wa_auth');
      fs.mkdirSync(authDir, { recursive: true });

      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      let version: [number, number, number] | undefined;
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        // fallback to bundled version when offline
      }

      const sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        logger: pino({ level: 'silent' }),
        browser: ['Barbearia Dr. Rock', 'Desktop', '2.0.0'],
        printQRInTerminal: false,
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      this.sock = sock;
      sock.ev.on('creds.update', saveCreds);

      sock.ev.on(
        'connection.update',
        async (update: {
          connection?: string;
          lastDisconnect?: { error?: { output?: { statusCode?: number }; message?: string } };
          qr?: string;
        }) => {
          if (update.qr) {
            try {
              this.qrDataUrl = await QRCode.toDataURL(update.qr, { width: 300, margin: 2 });
              this.state = 'qr_ready';
              this.emitStatus();
            } catch (e) {
              this.lastError = e instanceof Error ? e.message : String(e);
            }
          }

          if (update.connection === 'open') {
            this.state = 'connected';
            this.qrDataUrl = '';
            this.lastError = '';
            const me = sock.user;
            this.connectedNumber = me?.id ? String(me.id).split(':')[0].split('@')[0] : '';
            this.connectedName = me?.name || 'WhatsApp Conectado';
            this.emitStatus();
          }

          if (update.connection === 'close') {
            const statusCode = update.lastDisconnect?.error?.output?.statusCode;
            const loggedOut = statusCode === DisconnectReason.loggedOut;
            this.sock = null;
            this.qrDataUrl = '';

            if (loggedOut) {
              this.state = 'disconnected';
              this.connectedNumber = '';
              this.connectedName = '';
              this.lastError = 'Sessão desconectada no celular. Escaneie o QR Code novamente.';
              try {
                fs.rmSync(authDir, { recursive: true, force: true });
              } catch {
                // ignore
              }
              this.emitStatus();
            } else if (!this.manualDisconnect) {
              this.state = 'connecting';
              this.lastError = update.lastDisconnect?.error?.message || 'Reconectando ao WhatsApp...';
              this.emitStatus();
              if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
              this.reconnectTimer = setTimeout(() => {
                this.state = 'disconnected';
                this.connectBaileys().catch(() => {});
              }, 4000);
            } else {
              this.state = 'disconnected';
              this.emitStatus();
            }
          }
        }
      );

      return this.getStatus();
    } catch (err) {
      this.state = 'disconnected';
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitStatus();
      return this.getStatus();
    }
  }

  async disconnect(clearSession = false): Promise<void> {
    this.manualDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.sock) {
      try {
        if (clearSession) await this.sock.logout();
        else this.sock.end(undefined);
      } catch {
        // ignore
      }
      this.sock = null;
    }
    if (clearSession && this.authDir && fs.existsSync(this.authDir)) {
      fs.rmSync(this.authDir, { recursive: true, force: true });
    }
    this.state = 'disconnected';
    this.qrDataUrl = '';
    this.connectedNumber = '';
    this.connectedName = '';
    this.lastError = '';
    this.emitStatus();
  }

  async sendText(params: {
    phone: string;
    message: string;
    appointmentId?: string | null;
    recipientRole: 'CUSTOMER' | 'BARBER';
    eventType: string;
  }): Promise<{ sent: boolean; status: 'SENT' | 'QUEUED_MANUAL' | 'FAILED'; waMeUrl: string; error?: string }> {
    const cleanPhone = normalizePhone(params.phone);
    const waMeUrl = buildWaMeUrl(cleanPhone, params.message);
    const db = getDb();
    const mode = this.getMode();

    if (!cleanPhone) {
      return { sent: false, status: 'FAILED', waMeUrl: '', error: 'Telefone vazio' };
    }

    let status: 'SENT' | 'QUEUED_MANUAL' | 'FAILED' = 'QUEUED_MANUAL';
    let errorMessage = '';

    try {
      if (mode === 'baileys' && this.sock && this.state === 'connected') {
        const jid = `${cleanPhone}@s.whatsapp.net`;
        await this.sock.sendMessage(jid, { text: params.message });
        status = 'SENT';
      } else if (mode === 'evolution') {
        const evoUrl = getSetting(db, 'evolution_url', '').replace(/\/+$/, '');
        const evoKey = getSetting(db, 'evolution_api_key', '');
        const evoInstance = getSetting(db, 'evolution_instance', '');
        if (evoUrl && evoKey && evoInstance) {
          const res = await fetch(`${evoUrl}/message/sendText/${encodeURIComponent(evoInstance)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: evoKey },
            body: JSON.stringify({ number: cleanPhone, text: params.message }),
          });
          if (res.ok) {
            status = 'SENT';
          } else {
            status = 'FAILED';
            errorMessage = `Evolution API HTTP ${res.status}`;
          }
        } else {
          status = 'QUEUED_MANUAL';
          errorMessage = 'Evolution API não configurada; use o link wa.me.';
        }
      } else {
        status = 'QUEUED_MANUAL';
        if (mode === 'baileys') {
          errorMessage = 'WhatsApp ainda não conectado por QR Code (use o link wa.me ou conecte em Configurações).';
        }
      }
    } catch (err) {
      status = 'FAILED';
      errorMessage = err instanceof Error ? err.message : String(err);
    }

    db.prepare(
      `INSERT INTO whatsapp_logs (id, appointment_id, recipient_phone, recipient_role, event_type, message_text, status, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('wal'),
      params.appointmentId || null,
      cleanPhone,
      params.recipientRole,
      params.eventType,
      params.message,
      status,
      errorMessage,
      new Date().toISOString()
    );

    return { sent: status === 'SENT', status, waMeUrl, error: errorMessage || undefined };
  }

  updateConfig(cfg: {
    mode?: 'baileys' | 'evolution' | 'manual';
    evolutionUrl?: string;
    evolutionApiKey?: string;
    evolutionInstance?: string;
  }): WhatsAppStatus {
    const db = getDb();
    if (cfg.mode) setSetting(db, 'whatsapp_mode', cfg.mode);
    if (cfg.evolutionUrl !== undefined) setSetting(db, 'evolution_url', cfg.evolutionUrl.trim());
    if (cfg.evolutionApiKey !== undefined) setSetting(db, 'evolution_api_key', cfg.evolutionApiKey.trim());
    if (cfg.evolutionInstance !== undefined) setSetting(db, 'evolution_instance', cfg.evolutionInstance.trim());
    this.emitStatus();
    return this.getStatus();
  }
}

export const whatsappService = new WhatsAppService();
