import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { api, getStoredToken } from '../lib/api';
import { formatBRL, formatDateTimeBr, parseMoneyToCents, PAYMENT_LABELS, todayIsoDate } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/Modal';

interface Summary {
  totals: {
    gross_income_cents: number;
    expenses_cents: number;
    total_commissions_cents: number;
    pending_commissions_cents: number;
    net_profit_cents: number;
    avg_ticket_cents: number;
    sales_count: number;
  };
  byShop: Array<{
    shop_id: string;
    shop_name: string;
    shop_color: string;
    income_cents: number;
    expense_cents: number;
    commission_cents: number;
    count: number;
  }>;
  commissions: Array<{
    barber_id: string;
    barber_name: string;
    commission_rate: number;
    services_count: number;
    revenue_cents: number;
    total_commission_cents: number;
    pending_commission_cents: number;
    paid_commission_cents: number;
  }>;
  transactions: Array<{
    id: string;
    shop_name: string;
    barber_name: string | null;
    type: string;
    category: string;
    description: string;
    amount_cents: number;
    commission_cents: number;
    payment_method: string;
    occurred_at: string;
  }>;
}

export const Finance: React.FC = () => {
  const { user, shops, selectedShopId, showToast } = useAuth();
  const today = todayIsoDate();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<Summary | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    shop_id: '',
    type: 'EXPENSE' as 'INCOME' | 'EXPENSE',
    category: 'Insumos',
    description: '',
    amount: '',
    payment_method: 'PIX',
  });

  const isManager = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const load = () => {
    const qs = new URLSearchParams({ from, to });
    if (selectedShopId !== 'ALL') qs.set('shopId', selectedShopId);
    api<Summary>(`/api/finance/summary?${qs.toString()}`).then(setData).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [from, to, selectedShopId]);

  const handleSaveTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/finance/transactions', {
      method: 'POST',
      body: {
        shop_id: form.shop_id || shops[0]?.id,
        type: form.type,
        category: form.category,
        description: form.description,
        amount_cents: parseMoneyToCents(form.amount),
        payment_method: form.payment_method,
      },
    });
    setModalOpen(false);
    setForm({ shop_id: '', type: 'EXPENSE', category: 'Insumos', description: '', amount: '', payment_method: 'PIX' });
    showToast('Lançamento salvo', 'Fluxo de caixa atualizado.');
    load();
  };

  const payCommission = async (barberId: string, barberName: string) => {
    if (!confirm(`Confirmar pagamento das comissões pendentes de ${barberName}?`)) return;
    await api('/api/finance/commissions/pay', {
      method: 'POST',
      body: { barber_id: barberId, shop_id: selectedShopId, payment_method: 'PIX' },
    });
    showToast('Comissão liquidada!', `Repasse registrado para ${barberName}.`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-zinc-100">Financeiro & Comissões</h2>
          <p className="text-xs text-zinc-400">Fluxo de caixa consolidado, faturamento por unidade e repasses da equipe</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-2 text-xs text-zinc-200"
          />
          <span className="text-xs text-zinc-500">até</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-2 text-xs text-zinc-200"
          />

          {isManager && (
            <>
              <a
                href={`/api/finance/export.csv?token=${encodeURIComponent(getStoredToken())}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-amber-500/40"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
              <button
                type="button"
                onClick={() => {
                  setForm((f) => ({ ...f, shop_id: selectedShopId !== 'ALL' ? selectedShopId : shops[0]?.id || '' }));
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
              >
                <Plus className="h-4 w-4" /> Lançar Caixa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Totals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Entradas Brutas</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-400">{formatBRL(data?.totals.gross_income_cents || 0)}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Despesas</span>
            <TrendingDown className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-rose-400">{formatBRL(data?.totals.expenses_cents || 0)}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Comissões Pendentes</span>
            <Wallet className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-400">{formatBRL(data?.totals.pending_commissions_cents || 0)}</p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Lucro Líquido</span>
            <CheckCircle2 className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-100">{formatBRL(data?.totals.net_profit_cents || 0)}</p>
        </div>
      </div>

      {/* Commissions per Barber */}
      <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
        <h3 className="mb-4 text-sm font-bold text-zinc-100">Comissões por Barbeiro</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {data?.commissions.map((c) => (
            <div key={c.barber_id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#171721] p-4">
              <div>
                <p className="text-sm font-bold text-zinc-100">{c.barber_name}</p>
                <p className="text-xs text-zinc-400">
                  {c.services_count} serviço(s) • Produção: {formatBRL(c.revenue_cents)} ({c.commission_rate}%)
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Já pago: <span className="text-emerald-400">{formatBRL(c.paid_commission_cents)}</span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-zinc-400">A pagar</p>
                <p className="text-lg font-black text-amber-400">{formatBRL(c.pending_commission_cents)}</p>
                {isManager && c.pending_commission_cents > 0 && (
                  <button
                    type="button"
                    onClick={() => payCommission(c.barber_id, c.barber_name)}
                    className="mt-1.5 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
                  >
                    Marcar Pago
                  </button>
                )}
              </div>
            </div>
          ))}
          {(!data || data.commissions.length === 0) && (
            <p className="text-xs text-zinc-500">Nenhuma comissão gerada neste período.</p>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
        <h3 className="mb-4 text-sm font-bold text-zinc-100">Movimentações Recentes</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="pb-2 pr-3">Data</th>
                <th className="pb-2 pr-3">Loja</th>
                <th className="pb-2 pr-3">Descrição</th>
                <th className="pb-2 pr-3">Pagamento</th>
                <th className="pb-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {data?.transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 text-zinc-400">{formatDateTimeBr(t.occurred_at)}</td>
                  <td className="py-2.5 pr-3 text-zinc-300">{t.shop_name}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-medium text-zinc-100">{t.description}</span>
                    {t.barber_name && <span className="ml-1.5 text-zinc-500">({t.barber_name})</span>}
                  </td>
                  <td className="py-2.5 pr-3 text-zinc-400">{PAYMENT_LABELS[t.payment_method] || t.payment_method}</td>
                  <td
                    className={`py-2.5 text-right font-bold ${
                      t.type === 'INCOME' ? 'text-emerald-400' : t.type === 'EXPENSE' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {t.type === 'INCOME' ? '+' : '-'}
                    {formatBRL(t.amount_cents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Manual Transaction */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Novo Lançamento no Caixa">
        <form onSubmit={handleSaveTrx} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Tipo</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'INCOME' | 'EXPENSE' })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              >
                <option value="EXPENSE">Despesa / Saída</option>
                <option value="INCOME">Receita / Entrada</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Unidade</label>
              <select
                value={form.shop_id}
                onChange={(e) => setForm({ ...form, shop_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Descrição</label>
            <input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ex: Compra de lâminas e toalhas" className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Valor (R$)</label>
              <input required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="150,00" className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Forma</label>
              <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <option value="PIX">PIX</option>
                <option value="CASH">Dinheiro</option>
                <option value="CREDIT">Crédito</option>
                <option value="DEBIT">Débito</option>
              </select>
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
            Salvar Lançamento
          </button>
        </form>
      </Modal>
    </div>
  );
};
