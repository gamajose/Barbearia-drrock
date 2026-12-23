import React, { useEffect, useState } from 'react';
import { CalendarSync as CalSyncIcon, Copy, ExternalLink, Smartphone, Store, User } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

interface FeedItem {
  id?: string;
  label?: string;
  name?: string;
  color?: string;
  httpsUrl: string;
  webcalUrl: string;
  googleSubUrl: string;
  qrDataUrl?: string;
}

interface CalendarLinksResponse {
  baseUrl: string;
  myFeed: FeedItem;
  globalFeed?: FeedItem;
  shopFeeds?: FeedItem[];
  barberFeeds?: FeedItem[];
}

export const CalendarSync: React.FC = () => {
  const { showToast } = useAuth();
  const [data, setData] = useState<CalendarLinksResponse | null>(null);

  useEffect(() => {
    api<CalendarLinksResponse>('/api/calendar/links').then(setData).catch(() => {});
  }, []);

  const copy = (url: string, label: string) => {
    navigator.clipboard.writeText(url);
    showToast('Link copiado!', `Link .ics de "${label}" copiado para a área de transferência.`);
  };

  if (!data) {
    return <p className="py-12 text-center text-sm text-zinc-500">Carregando links de calendário...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-extrabold text-zinc-100">
          <CalSyncIcon className="h-6 w-6 text-amber-400" /> Sincronizar com Calendário do Celular
        </h2>
        <p className="text-xs text-zinc-400">
          Assine uma única vez no Google Agenda, iPhone (Apple Calendar) ou Outlook — novos cortes, remarcações e cancelamentos aparecem automaticamente no celular!
        </p>
      </div>

      {/* My Personal Feed */}
      <div className="grid gap-6 rounded-2xl border border-amber-500/30 bg-[#12121a] p-5 md:grid-cols-3">
        <div className="space-y-3 md:col-span-2">
          <span className="rounded-md bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            SUA AGENDA PESSOAL (IDENTIFICA A LOJA AUTOMATICAMENTE)
          </span>
          <h3 className="text-lg font-bold text-zinc-100">{data.myFeed.label}</h3>
          <p className="text-xs text-zinc-400">
            Os eventos aparecem como <code className="text-amber-300">[Unidade Shopping] Combo Dr. Rock — Carlos</code>, com alerta 30 min antes e motivo de cancelamento caso o cliente desista.
          </p>

          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href={data.myFeed.googleSubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Assinar no Google Agenda
            </a>
            <a
              href={data.myFeed.webcalUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/40"
            >
              <Smartphone className="h-3.5 w-3.5" /> Assinar no iPhone / Outlook
            </a>
            <button
              type="button"
              onClick={() => copy(data.myFeed.httpsUrl, data.myFeed.label || 'Minha Agenda')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-300 hover:border-amber-500/40"
            >
              <Copy className="h-3.5 w-3.5" /> Copiar URL .ics
            </button>
          </div>

          <p className="break-all rounded-lg bg-zinc-950 p-2.5 font-mono text-[11px] text-zinc-400">
            {data.myFeed.httpsUrl}
          </p>
        </div>

        {data.myFeed.qrDataUrl && (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-zinc-950 p-4 text-center">
            <img src={data.myFeed.qrDataUrl} alt="QR Code Calendário" className="h-40 w-40 rounded-xl bg-white p-2" />
            <p className="mt-2 text-[11px] text-zinc-400">Escaneie com a câmera do celular para assinar</p>
          </div>
        )}
      </div>

      {/* Admin Global & Per-Shop Feeds */}
      {data.globalFeed && (
        <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-100">Agenda Consolidada do Dono (Todas as Lojas)</h3>
              <p className="text-xs text-zinc-400">Veja todos os atendimentos de todas as unidades no calendário do seu celular</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={data.globalFeed.googleSubUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-zinc-950"
              >
                Google Agenda
              </a>
              <a
                href={data.globalFeed.webcalUrl}
                className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-200"
              >
                Apple / iPhone
              </a>
              <button
                type="button"
                onClick={() => copy(data.globalFeed!.httpsUrl, 'Todas as Lojas')}
                className="rounded-xl border border-zinc-800 px-3 py-2 text-xs text-zinc-300"
              >
                Copiar .ics
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-Shop Feeds */}
      {data.shopFeeds && data.shopFeeds.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-200">
            <Store className="h-4 w-4 text-amber-400" /> Calendário por Unidade (Loja)
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {data.shopFeeds.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#12121a] p-4">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="text-sm font-bold text-zinc-100">{s.name}</span>
                </div>
                <div className="flex gap-1.5">
                  <a href={s.googleSubUrl} target="_blank" rel="noreferrer" className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-amber-300">
                    Google
                  </a>
                  <button type="button" onClick={() => copy(s.httpsUrl, s.name || 'Loja')} className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300">
                    Copiar .ics
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-Barber Feeds */}
      {data.barberFeeds && data.barberFeeds.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-200">
            <User className="h-4 w-4 text-amber-400" /> Link Individual de Cada Barbeiro (Envie no WhatsApp do Barbeiro!)
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {data.barberFeeds.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#12121a] p-4">
                <span className="text-sm font-bold text-zinc-100">{b.name}</span>
                <div className="flex gap-1.5">
                  <a href={b.googleSubUrl} target="_blank" rel="noreferrer" className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    Google
                  </a>
                  <a href={b.webcalUrl} className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200">
                    iPhone
                  </a>
                  <button type="button" onClick={() => copy(b.httpsUrl, b.name || 'Barbeiro')} className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300">
                    Copiar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
