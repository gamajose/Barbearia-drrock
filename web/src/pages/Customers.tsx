import React, { useEffect, useState } from 'react';
import { History, MessageCircle, Plus, Search, UserCheck, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatBRL, formatDateTimeBr, formatPhoneDisplay } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';

interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  total_visits: number;
  total_spent_cents: number;
  last_visit: string | null;
  days_since_last_visit: number | null;
  preferred_shop_name: string | null;
  preferred_barber_name: string | null;
  reengage_wa_url: string;
}

export const Customers: React.FC = () => {
  const { showToast } = useAuth();
  const [tab, setTab] = useState<'all' | 'inactive'>('all');
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [historyData, setHistoryData] = useState<{
    customer: Customer;
    appointments: Array<{
      id: string;
      service_name: string;
      shop_name: string;
      barber_name: string;
      start_time: string;
      price_cents: number;
      status: string;
    }>;
  } | null>(null);

  const [form, setForm] = useState({ name: '', phone: '', email: '', notes: '' });

  const load = () => {
    const qs = new URLSearchParams();
    if (search) qs.set('q', search);
    if (tab === 'inactive') qs.set('inactiveDays', '20');
    api<Customer[]>(`/api/customers?${qs.toString()}`).then(setCustomers).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [tab, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api(`/api/customers/${editing.id}`, { method: 'PUT', body: form });
        showToast('Cliente atualizado', `${form.name} salvo com sucesso.`);
      } else {
        await api('/api/customers', { method: 'POST', body: form });
        showToast('Cliente cadastrado', `${form.name} adicionado ao CRM.`);
      }
      setCreateOpen(false);
      setEditing(null);
      setForm({ name: '', phone: '', email: '', notes: '' });
      load();
    } catch (err) {
      showToast('Erro', err instanceof Error ? err.message : 'Falha ao salvar cliente');
    }
  };

  const openHistory = async (c: Customer) => {
    const res = await api<{ customer: Customer; appointments: Array<any> }>(`/api/customers/${c.id}/history`);
    setHistoryData(res);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-zinc-100">CRM de Clientes</h2>
          <p className="text-xs text-zinc-400">Histórico de cortes, preferências e retorno inteligente via WhatsApp</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ name: '', phone: '', email: '', notes: '' });
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> Novo Cliente
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              tab === 'all'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-[#14141b] text-zinc-400'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" /> Todos os Clientes
          </button>
          <button
            type="button"
            onClick={() => setTab('inactive')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              tab === 'inactive'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-[#14141b] text-zinc-400'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5" /> Sem retorno (+20 dias)
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome, WhatsApp ou nota..."
            className="w-full rounded-xl border border-zinc-800 bg-[#14141b] py-2 pr-3 pl-9 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {customers.map((c) => (
          <div key={c.id} className="rounded-2xl border border-zinc-800/90 bg-[#12121a] p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-zinc-100">{c.name}</h3>
                <p className="text-xs text-zinc-400">{formatPhoneDisplay(c.phone)}</p>
              </div>
              <div className="text-right">
                <span className="text-sm font-black text-emerald-400">{formatBRL(c.total_spent_cents)}</span>
                <p className="text-[11px] text-zinc-500">{c.total_visits} corte(s)</p>
              </div>
            </div>

            {c.notes && (
              <p className="mt-2 rounded-lg bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300">📝 {c.notes}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 text-[11px] text-zinc-500">
              <span>
                {c.last_visit
                  ? `Última visita: ${formatDateTimeBr(c.last_visit)} (${c.days_since_last_visit}d)`
                  : 'Ainda sem visitas'}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => openHistory(c)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:border-amber-500/40"
                >
                  <History className="h-3.5 w-3.5" /> Histórico
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(c);
                    setForm({ name: c.name, phone: c.phone, email: c.email || '', notes: c.notes || '' });
                    setCreateOpen(true);
                  }}
                  className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:border-amber-500/40"
                >
                  Editar
                </button>
                {c.reengage_wa_url && (
                  <a
                    href={c.reengage_wa_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Chamar
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
        {customers.length === 0 && (
          <p className="col-span-2 py-10 text-center text-xs text-zinc-500">Nenhum cliente encontrado.</p>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editing ? 'Editar Cliente' : 'Cadastrar Cliente'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Nome completo</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">WhatsApp</label>
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="(11) 99999-9999"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Preferências / Observações de corte</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Ex: Degradê médio navalhado, não gosta de gel"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400"
          >
            Salvar Cliente
          </button>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={historyData ? `Histórico — ${historyData.customer.name}` : 'Histórico'}
      >
        {historyData && (
          <div className="space-y-3">
            {historyData.appointments.length === 0 ? (
              <p className="text-xs text-zinc-500">Sem atendimentos registrados.</p>
            ) : (
              historyData.appointments.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div>
                    <p className="text-sm font-bold text-zinc-100">{a.service_name}</p>
                    <p className="text-xs text-zinc-400">
                      {formatDateTimeBr(a.start_time)} • {a.shop_name} • {a.barber_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-emerald-400">{formatBRL(a.price_cents)}</p>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
