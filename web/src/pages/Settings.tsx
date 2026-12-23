import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Globe,
  MessageCircle,
  Power,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { api, getStoredToken } from '../lib/api';
import { formatDateTimeBr } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';

interface WaStatus {
  mode: 'baileys' | 'evolution' | 'manual';
  state: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
  connectedNumber: string;
  connectedName: string;
  qrDataUrl: string;
  lastError: string;
  evolutionUrl: string;
  evolutionInstance: string;
}

interface TunnelStatus {
  running: boolean;
  starting: boolean;
  mode: 'quick' | 'named';
  publicUrl: string;
  lanUrl: string;
  localUrl: string;
  binaryAvailable: boolean;
  lastError: string;
  qrDataUrl?: string;
}

export const Settings: React.FC = () => {
  const { showToast, refreshSession } = useAuth();
  const [tab, setTab] = useState<'whatsapp' | 'tunnel' | 'general'>('whatsapp');

  const [wa, setWa] = useState<WaStatus | null>(null);
  const [waLogs, setWaLogs] = useState<Array<any>>([]);
  const [evoForm, setEvoForm] = useState({ mode: 'baileys', evolutionUrl: '', evolutionApiKey: '', evolutionInstance: '' });
  const [testPhone, setTestPhone] = useState('');

  const [tunnel, setTunnel] = useState<TunnelStatus | null>(null);
  const [tunnelMode, setTunnelMode] = useState<'quick' | 'named'>('quick');
  const [tunnelToken, setTunnelToken] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [tunnelBusy, setTunnelBusy] = useState(false);

  const [general, setGeneral] = useState({
    business_name: 'Barbearia Dr. Rock',
    reminder_hours_before: 2,
    tunnel_autostart: false,
  });

  const loadAll = async () => {
    const [waRes, logsRes, tunRes, cfgRes] = await Promise.all([
      api<WaStatus>('/api/whatsapp/status'),
      api<Array<any>>('/api/whatsapp/logs').catch(() => []),
      api<TunnelStatus>('/api/system/tunnel/status'),
      api<Record<string, string>>('/api/system/settings').catch(() => ({} as Record<string, string>)),
    ]);
    setWa(waRes);
    setWaLogs(logsRes);
    setEvoForm({
      mode: waRes.mode,
      evolutionUrl: waRes.evolutionUrl || '',
      evolutionApiKey: '',
      evolutionInstance: waRes.evolutionInstance || '',
    });
    setTunnel(tunRes);
    setTunnelMode((cfgRes.tunnel_mode as 'quick' | 'named') || 'quick');
    setTunnelToken(cfgRes.tunnel_token || '');
    setCustomDomain(cfgRes.public_base_url || '');
    setGeneral({
      business_name: cfgRes.business_name || 'Barbearia Dr. Rock',
      reminder_hours_before: Number(cfgRes.reminder_hours_before || 2),
      tunnel_autostart: cfgRes.tunnel_autostart === 'true',
    });
  };

  useEffect(() => {
    loadAll();
    const id = setInterval(() => {
      api<WaStatus>('/api/whatsapp/status').then(setWa).catch(() => {});
      api<TunnelStatus>('/api/system/tunnel/status').then(setTunnel).catch(() => {});
    }, 4000);
    return () => clearInterval(id);
  }, []);

  const connectWa = async () => {
    const res = await api<WaStatus>('/api/whatsapp/connect', { method: 'POST' });
    setWa(res);
    showToast('Conectando WhatsApp', 'Aguarde alguns segundos para o QR Code aparecer.');
  };

  const disconnectWa = async (clearSession: boolean) => {
    const res = await api<WaStatus>('/api/whatsapp/disconnect', { method: 'POST', body: { clearSession } });
    setWa(res);
    showToast('WhatsApp desconectado', clearSession ? 'Sessão removida.' : 'Conexão pausada.');
  };

  const saveWaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api<WaStatus>('/api/whatsapp/config', { method: 'PUT', body: evoForm });
    setWa(res);
    showToast('WhatsApp configurado', `Modo ativo: ${res.mode}`);
  };

  const sendTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api<{ sent: boolean; waMeUrl: string; error?: string }>('/api/whatsapp/test', {
      method: 'POST',
      body: { phone: testPhone },
    });
    if (res.sent) {
      showToast('Teste enviado!', 'Mensagem entregue no WhatsApp informado.');
    } else {
      showToast('Envio manual / aviso', res.error || 'Abra o link wa.me para testar.');
    }
    loadAll();
  };

  const startTunnel = async () => {
    setTunnelBusy(true);
    try {
      const res = await api<TunnelStatus>('/api/system/tunnel/start', {
        method: 'POST',
        body: { mode: tunnelMode, token: tunnelToken, customDomain },
      });
      setTunnel(res);
      showToast('Túnel Cloudflare ativo!', res.publicUrl || 'Conectado com sucesso.');
    } catch (err) {
      showToast('Erro no túnel', err instanceof Error ? err.message : 'Falha ao iniciar');
    } finally {
      setTunnelBusy(false);
    }
  };

  const stopTunnel = async () => {
    const res = await api<TunnelStatus>('/api/system/tunnel/stop', { method: 'POST' });
    setTunnel(res);
    showToast('Túnel desligado', 'Acesso externo encerrado.');
  };

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/system/settings', { method: 'PUT', body: general });
    await refreshSession();
    showToast('Configurações salvas!', 'Alterações aplicadas.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-zinc-100">WhatsApp, Acesso Remoto & Backup</h2>
        <p className="text-xs text-zinc-400">
          Tudo roda 100% no PC da barbearia — conecte seu WhatsApp por QR Code e ative o Túnel Seguro para acessar de casa no celular!
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('whatsapp')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold ${
            tab === 'whatsapp' ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-[#14141b] text-zinc-400'
          }`}
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp Automático
        </button>
        <button
          type="button"
          onClick={() => setTab('tunnel')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold ${
            tab === 'tunnel' ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-[#14141b] text-zinc-400'
          }`}
        >
          <Globe className="h-4 w-4" /> Acesso Remoto (Mobile / Web)
        </button>
        <button
          type="button"
          onClick={() => setTab('general')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold ${
            tab === 'general' ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-[#14141b] text-zinc-400'
          }`}
        >
          <Database className="h-4 w-4" /> Backup & Geral
        </button>
      </div>

      {/* TAB 1: WHATSAPP */}
      {tab === 'whatsapp' && wa && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-zinc-100">
                <QrCode className="h-5 w-5 text-emerald-400" /> Conexão Direta por QR Code
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  wa.state === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : wa.state === 'qr_ready'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {wa.state === 'connected'
                  ? 'Conectado'
                  : wa.state === 'qr_ready'
                  ? 'Aguardando leitura QR'
                  : wa.state === 'connecting'
                  ? 'Conectando...'
                  : 'Desconectado'}
              </span>
            </div>

            {wa.state === 'connected' ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4" /> {wa.connectedName} ({wa.connectedNumber})
                </p>
                <p className="mt-1 text-emerald-300/80">
                  Confirmações, lembretes e alertas aos barbeiros (incluindo cancelamentos com motivo e remarcações) estão sendo enviados automaticamente!
                </p>
                <button
                  type="button"
                  onClick={() => disconnectWa(true)}
                  className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300"
                >
                  Desconectar WhatsApp
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {wa.qrDataUrl ? (
                  <div className="flex flex-col items-center rounded-2xl bg-zinc-950 p-5 text-center">
                    <img src={wa.qrDataUrl} alt="QR Code WhatsApp" className="h-56 w-56 rounded-xl bg-white p-2" />
                    <p className="mt-3 text-xs text-zinc-300">
                      Abra o WhatsApp da barbearia → <strong>Dispositivos conectados</strong> → <strong>Conectar dispositivo</strong>
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center">
                    <p className="text-xs text-zinc-400">
                      Clique abaixo para gerar o QR Code e conectar o WhatsApp da barbearia sem pagar mensalidade de API.
                    </p>
                    <button
                      type="button"
                      onClick={connectWa}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                    >
                      <QrCode className="h-4 w-4" /> Gerar QR Code do WhatsApp
                    </button>
                  </div>
                )}
                {wa.lastError && <p className="text-xs text-rose-400">{wa.lastError}</p>}
              </div>
            )}

            {/* Test Message */}
            <form onSubmit={sendTestWa} className="border-t border-zinc-800 pt-4">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Enviar Mensagem de Teste</label>
              <div className="flex gap-2">
                <input
                  required
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
                >
                  <Send className="h-3.5 w-3.5" /> Testar
                </button>
              </div>
            </form>
          </div>

          {/* Right: Mode / Evolution API + Delivery Logs */}
          <div className="space-y-4">
            <form onSubmit={saveWaConfig} className="space-y-3 rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
              <h3 className="text-sm font-bold text-zinc-100">Motor de Disparo (Avançado / Evolution API)</h3>
              <select
                value={evoForm.mode}
                onChange={(e) => setEvoForm({ ...evoForm, mode: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="baileys">Bridge Local Integrada (QR Code direto no app — Recomendado)</option>
                <option value="evolution">Evolution API Externa (URL + API Key)</option>
                <option value="manual">Manual via link wa.me (sem conexão contínua)</option>
              </select>

              {evoForm.mode === 'evolution' && (
                <div className="space-y-2">
                  <input
                    value={evoForm.evolutionUrl}
                    onChange={(e) => setEvoForm({ ...evoForm, evolutionUrl: e.target.value })}
                    placeholder="URL da Evolution API (ex: http://localhost:8080)"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                  />
                  <input
                    value={evoForm.evolutionInstance}
                    onChange={(e) => setEvoForm({ ...evoForm, evolutionInstance: e.target.value })}
                    placeholder="Nome da instância (ex: drrock)"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                  />
                  <input
                    value={evoForm.evolutionApiKey}
                    onChange={(e) => setEvoForm({ ...evoForm, evolutionApiKey: e.target.value })}
                    placeholder="API Key"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <button type="submit" className="rounded-xl bg-zinc-800 px-4 py-2 text-xs font-bold text-zinc-100 hover:bg-zinc-700">
                Salvar Modo de Envio
              </button>
            </form>

            <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
              <h3 className="mb-3 text-sm font-bold text-zinc-100">Últimos Envios de WhatsApp</h3>
              <div className="max-h-60 space-y-2 overflow-y-auto text-xs">
                {waLogs.length === 0 ? (
                  <p className="text-zinc-500">Nenhuma mensagem registrada ainda.</p>
                ) : (
                  waLogs.map((l) => (
                    <div key={l.id} className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-zinc-200">
                          {l.event_type} → {l.recipient_phone}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            l.status === 'SENT'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : l.status === 'QUEUED_MANUAL'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {l.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-zinc-500">{formatDateTimeBr(l.created_at)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLOUDFLARE TUNNEL & MOBILE ACCESS */}
      {tab === 'tunnel' && tunnel && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-[#12121a] p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-zinc-100">
                  <ShieldCheck className="h-5 w-5 text-sky-400" /> Túnel Seguro Cloudflare (Acesso de Casa & Celular)
                </h3>
                <p className="text-xs text-zinc-400">
                  Permite que você em casa, seus barbeiros e clientes acessem o banco local deste PC via HTTPS seguro — sem servidor central!
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  tunnel.running ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {tunnel.running ? 'ONLINE' : 'DESLIGADO'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTunnelMode('quick')}
                className={`rounded-xl border p-3.5 text-left ${
                  tunnelMode === 'quick' ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <p className="text-xs font-bold text-zinc-100">Túnel Rápido (1 Clique — Grátis)</p>
                <p className="mt-1 text-[11px] text-zinc-400">Zero conta necessária. Gera um link HTTPS seguro instantâneo (*.trycloudflare.com).</p>
              </button>
              <button
                type="button"
                onClick={() => setTunnelMode('named')}
                className={`rounded-xl border p-3.5 text-left ${
                  tunnelMode === 'named' ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <p className="text-xs font-bold text-zinc-100">Domínio Fixo (Cloudflare Token)</p>
                <p className="mt-1 text-[11px] text-zinc-400">Link permanente (ex: agenda.suabarbearia.com.br) que nunca muda ao reiniciar o PC.</p>
              </button>
            </div>

            {tunnelMode === 'named' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="https://agenda.suabarbearia.com.br"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                />
                <input
                  value={tunnelToken}
                  onChange={(e) => setTunnelToken(e.target.value)}
                  placeholder="Token do Cloudflare Zero Trust Tunnel"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!tunnel.running ? (
                <button
                  type="button"
                  disabled={tunnelBusy}
                  onClick={startTunnel}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-bold text-zinc-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {tunnelBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
                  {tunnelBusy ? 'Iniciando túnel (baixando cloudflared se preciso)...' : 'Ativar Acesso Externo Agora'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopTunnel}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500/20 border border-rose-500/40 px-4 py-2.5 text-xs font-bold text-rose-300"
                >
                  <Power className="h-4 w-4" /> Desligar Túnel
                </button>
              )}
            </div>

            {tunnel.lastError && <p className="text-xs text-rose-400">{tunnel.lastError}</p>}

            {/* Active URLs */}
            <div className="space-y-2 border-t border-zinc-800 pt-4 text-xs">
              {tunnel.publicUrl && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div className="min-w-0">
                    <p className="font-bold text-emerald-300">Link Externo (Celular fora da loja / Casa / WhatsApp)</p>
                    <p className="truncate font-mono text-emerald-200">{tunnel.publicUrl}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(tunnel.publicUrl);
                      showToast('Link copiado!', tunnel.publicUrl);
                    }}
                    className="rounded-lg bg-emerald-500 px-2.5 py-1.5 font-bold text-zinc-950"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-bold text-zinc-300">
                    <Wifi className="h-3.5 w-3.5 text-amber-400" /> Link na Rede Wi-Fi da Barbearia
                  </p>
                  <p className="truncate font-mono text-zinc-400">{tunnel.lanUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(tunnel.lanUrl);
                    showToast('Link Wi-Fi copiado!', tunnel.lanUrl);
                  }}
                  className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-zinc-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Mobile QR Code Card */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-[#12121a] p-5 text-center">
            <h3 className="text-sm font-bold text-zinc-100">Abrir no Celular (App PWA)</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Aponte a câmera do celular e toque em <strong>Adicionar à Tela Inicial</strong> para usar como aplicativo!
            </p>
            {tunnel.qrDataUrl && (
              <img src={tunnel.qrDataUrl} alt="QR Acesso Mobile" className="mt-4 h-48 w-48 rounded-2xl bg-white p-2.5" />
            )}
            <p className="mt-3 text-[11px] text-zinc-500">
              {tunnel.publicUrl ? 'Usando Túnel HTTPS (funciona no 4G/5G e em casa)' : 'Usando Wi-Fi local (ative o túnel para usar fora da loja)'}
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: BACKUP & GENERAL */}
      {tab === 'general' && (
        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={saveGeneral} className="space-y-4 rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
            <h3 className="text-base font-bold text-zinc-100">Preferências da Barbearia</h3>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Nome da Barbearia</label>
              <input
                value={general.business_name}
                onChange={(e) => setGeneral({ ...general, business_name: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Enviar lembrete no WhatsApp quantas horas antes?</label>
              <input
                type="number"
                min={0.5}
                max={48}
                step={0.5}
                value={general.reminder_hours_before}
                onChange={(e) => setGeneral({ ...general, reminder_hours_before: Number(e.target.value) })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={general.tunnel_autostart}
                onChange={(e) => setGeneral({ ...general, tunnel_autostart: e.target.checked })}
                className="accent-amber-500"
              />
              Iniciar Túnel Cloudflare automaticamente ao abrir o programa
            </label>
            <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
              Salvar Configurações
            </button>
          </form>

          <div className="space-y-4 rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
            <h3 className="text-base font-bold text-zinc-100">Backup Completo dos Dados (SQLite)</h3>
            <p className="text-xs text-zinc-400">
              Todos os agendamentos, clientes, lojas, barbeiros e financeiro ficam em um único arquivo SQLite seguro no seu computador. Baixe uma cópia de segurança quando quiser.
            </p>
            <a
              href={`/api/system/backup?token=${encodeURIComponent(getStoredToken())}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 py-3 text-sm font-bold text-amber-300 hover:bg-amber-500/20"
            >
              <Database className="h-4 w-4" /> Baixar Backup (.sqlite) Agora
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
