import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  DollarSign,
  Globe,
  MessageCircle,
  Plus,
  Scissors,
  TrendingUp,
  Users,
  CheckCircle2,
  Clock,
  Store,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatBRL, formatTimeBr, todayIsoDate } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { StatusBadge } from '../components/StatusBadge';

interface ApptRow {
  id: string;
  shop_id: string;
  shop_name: string;
  shop_color: string;
  barber_name: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  start_time: string;
  price_cents: number;
  status: string;
}

interface FinanceSummary {
  totals: {
    gross_income_cents: number;
    expenses_cents: number;
    net_profit_cents: number;
    pending_commissions_cents: number;
    avg_ticket_cents: number;
    sales_count: number;
  };
  byShop: Array<{
    shop_id: string;
    shop_name: string;
    shop_color: string;
    income_cents: number;
    count: number;
  }>;
}

export const Dashboard: React.FC = () => {
  const { user, selectedShopId, realtimeTick } = useAuth();
  const [todayAppts, setTodayAppts] = useState<ApptRow[]>([]);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [waState, setWaState] = useState<string>('disconnected');
  const [tunnelRunning, setTunnelRunning] = useState(false);
  const [tunnelUrl, setTunnelUrl] = useState('');
  const [loading, setLoading] = useState(true);

  const today = todayIsoDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  useEffect(() => {
    let active = true;
    const shopParam = selectedShopId !== 'ALL' ? `&shopId=${selectedShopId}` : '';

    Promise.all([
      api<ApptRow[]>(`/api/appointments?from=${today}&to=${today}${shopParam}`),
      api<FinanceSummary>(`/api/finance/summary?from=${monthStart}&to=${today}${shopParam}`),
      api<{ state: string }>('/api/whatsapp/status').catch(() => ({ state: 'disconnected' })),
      api<{ running: boolean; publicUrl: string }>('/api/system/tunnel/status').catch(() => ({
        running: false,
        publicUrl: '',
      })),
    ])
      .then(([appts, fin, wa, tun]) => {
        if (!active) return;
        setTodayAppts(appts);
        setFinance(fin);
        setWaState(wa.state);
        setTunnelRunning(tun.running);
        setTunnelUrl(tun.publicUrl);
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [selectedShopId, realtimeTick, today, monthStart]);

  const activeToday = todayAppts.filter((a) => a.status !== 'CANCELLED');
  const completedToday = todayAppts.filter((a) => a.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-zinc-100">
            Olá, {user?.name.split(' ')[0]} 🤘
          </h2>
          <p className="text-xs text-zinc-400">
            Visão geral em tempo real —{' '}
            {selectedShopId === 'ALL' ? 'Todas as unidades' : 'Unidade filtrada'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/configuracoes"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              waState === 'connected'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-zinc-800 bg-[#14141b] text-zinc-400 hover:border-amber-500/40'
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp: {waState === 'connected' ? 'Online' : 'Conectar'}
          </Link>

          <Link
            to="/configuracoes"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
              tunnelRunning
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                : 'border-zinc-800 bg-[#14141b] text-zinc-400 hover:border-amber-500/40'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {tunnelRunning ? 'Acesso Externo Ativo' : 'Ativar Acesso Remoto'}
          </Link>

          <Link
            to="/agenda"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Novo Agendamento
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Agenda Hoje</span>
            <Calendar className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-zinc-100">{activeToday.length}</p>
          <p className="mt-1 text-xs text-zinc-500">
            {completedToday.length} concluído(s) • {activeToday.length - completedToday.length} pendente(s)
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Faturamento (Mês)</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-emerald-400">
            {formatBRL(finance?.totals.gross_income_cents || 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {finance?.totals.sales_count || 0} atendimentos/vendas pagos
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Ticket Médio</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-zinc-100">
            {formatBRL(finance?.totals.avg_ticket_cents || 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Lucro líquido: {formatBRL(finance?.totals.net_profit_cents || 0)}</p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Comissões Pendentes</span>
            <Scissors className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-3xl font-black text-amber-400">
            {formatBRL(finance?.totals.pending_commissions_cents || 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            <Link to="/financeiro" className="text-amber-400 hover:underline">
              Ver repasses por barbeiro →
            </Link>
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Today's Agenda */}
        <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
              <Clock className="h-4 w-4 text-amber-400" /> Próximos Atendimentos de Hoje
            </h3>
            <Link to="/agenda" className="text-xs font-semibold text-amber-400 hover:underline">
              Abrir agenda completa →
            </Link>
          </div>

          {loading ? (
            <p className="py-8 text-center text-xs text-zinc-500">Carregando...</p>
          ) : todayAppts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 py-10 text-center">
              <p className="text-sm text-zinc-400">Nenhum agendamento para hoje ainda.</p>
              <Link
                to="/agenda"
                className="mt-3 inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" /> Agendar cliente
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayAppts.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-[#171721] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-14 flex-col items-center justify-center rounded-xl bg-zinc-900 text-amber-400 font-bold text-sm">
                      {formatTimeBr(a.start_time)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-zinc-100">{a.customer_name}</span>
                        <span
                          className="rounded-md px-2 py-0.5 text-[10px] font-bold text-zinc-950"
                          style={{ backgroundColor: a.shop_color || '#f59e0b' }}
                        >
                          {a.shop_name}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">
                        {a.service_name} • Barbeiro: <span className="text-zinc-200">{a.barber_name}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-bold text-zinc-200">{formatBRL(a.price_cents)}</span>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Multi-Shop Revenue & Quick Links */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-zinc-100">
              <Store className="h-4 w-4 text-amber-400" /> Desempenho por Unidade
            </h3>
            {finance?.byShop && finance.byShop.length > 0 ? (
              <div className="space-y-3">
                {finance.byShop.map((s) => (
                  <div key={s.shop_id} className="rounded-xl border border-zinc-800 bg-[#171721] p-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs font-bold text-zinc-200">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: s.shop_color || '#f59e0b' }}
                        />
                        {s.shop_name}
                      </span>
                      <span className="text-sm font-black text-emerald-400">{formatBRL(s.income_cents)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">{s.count} atendimento(s) no mês</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">Conclua atendimentos para ver o faturamento por loja.</p>
            )}
          </div>

          <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 to-transparent p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-amber-300">
              <CheckCircle2 className="h-4 w-4" /> Acesso Mobile & Clientes
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              {tunnelUrl
                ? `Túnel ativo em: ${tunnelUrl}`
                : 'Ative o Túnel Cloudflare para acessar de casa pelo celular e enviar links interativos no WhatsApp.'}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                to="/calendario"
                className="flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-500/40"
              >
                <Users className="h-3.5 w-3.5 text-amber-400" /> Sincronizar Calendário no Celular
              </Link>
              <a
                href="/agendar"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                Abrir Portal Público de Agendamento
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
