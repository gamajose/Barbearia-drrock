import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar as CalIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MessageCircle,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  addDaysIsoDate,
  formatBRL,
  formatDateBr,
  formatDateTimeBr,
  formatPhoneDisplay,
  formatTimeBr,
  todayIsoDate,
} from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';

interface Appt {
  id: string;
  shop_id: string;
  shop_name: string;
  shop_color: string;
  barber_id: string;
  barber_name: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  service_id: string | null;
  service_name: string;
  start_time: string;
  end_time: string;
  duration_min: number;
  price_cents: number;
  status: string;
  cancel_reason: string;
  notes: string;
  public_token: string;
  google_calendar_url: string;
}

interface Barber {
  id: string;
  name: string;
  role: string;
  shopIds: string[];
}

interface ServiceItem {
  id: string;
  shop_id: string | null;
  name: string;
  duration_min: number;
  price_cents: number;
  is_combo: number;
}

export const Agenda: React.FC = () => {
  const { user, shops, selectedShopId, realtimeTick, showToast } = useAuth();
  const [date, setDate] = useState(todayIsoDate());
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [barberFilter, setBarberFilter] = useState('ALL');
  const [appointments, setAppointments] = useState<Appt[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [newModal, setNewModal] = useState(false);
  const [checkoutApt, setCheckoutApt] = useState<Appt | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [cancelApt, setCancelApt] = useState<Appt | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleApt, setRescheduleApt] = useState<Appt | null>(null);
  const [reschedDate, setReschedDate] = useState(todayIsoDate());
  const [reschedSlots, setReschedSlots] = useState<string[]>([]);
  const [reschedSelected, setReschedSelected] = useState('');

  // New booking state
  const [form, setForm] = useState({
    shop_id: '',
    barber_id: '',
    service_id: '',
    date: todayIsoDate(),
    start_time: '',
    customer_name: '',
    customer_phone: '',
    notes: '',
    send_whatsapp: true,
  });
  const [slots, setSlots] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const endDate = viewMode === 'week' ? addDaysIsoDate(date, 6) : date;
      const qs = new URLSearchParams({ from: date, to: endDate });
      if (selectedShopId !== 'ALL') qs.set('shopId', selectedShopId);
      if (barberFilter !== 'ALL') qs.set('barberId', barberFilter);

      const [appts, usrs, svcs] = await Promise.all([
        api<Appt[]>(`/api/appointments?${qs.toString()}`),
        api<Barber[]>('/api/users'),
        api<ServiceItem[]>('/api/catalog/services'),
      ]);
      setAppointments(appts);
      setBarbers(usrs);
      setServices(svcs);
    } finally {
      setLoading(false);
    }
  }, [date, viewMode, selectedShopId, barberFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, realtimeTick]);

  // Open New Booking modal with sensible defaults
  const openNewModal = () => {
    const defaultShop = selectedShopId !== 'ALL' ? selectedShopId : shops[0]?.id || '';
    const defaultBarber = user?.role === 'BARBER' ? user.id : barbers[0]?.id || user?.id || '';
    const defaultSvc = services[0]?.id || '';
    setForm({
      shop_id: defaultShop,
      barber_id: defaultBarber,
      service_id: defaultSvc,
      date,
      start_time: '',
      customer_name: '',
      customer_phone: '',
      notes: '',
      send_whatsapp: true,
    });
    setNewModal(true);
  };

  // Load slots for new booking
  useEffect(() => {
    if (!newModal || !form.shop_id || !form.barber_id || !form.date) return;
    const svc = services.find((s) => s.id === form.service_id);
    const dur = svc?.duration_min || 30;
    api<{ slots: string[] }>(
      `/api/appointments/slots?shopId=${form.shop_id}&barberId=${form.barber_id}&date=${form.date}&durationMin=${dur}&allowPast=true`
    )
      .then((res) => {
        setSlots(res.slots);
        if (res.slots.length > 0 && !res.slots.includes(form.start_time)) {
          setForm((f) => ({ ...f, start_time: res.slots[0] }));
        }
      })
      .catch(() => setSlots([]));
  }, [newModal, form.shop_id, form.barber_id, form.service_id, form.date, services]);

  // Load slots for reschedule modal
  useEffect(() => {
    if (!rescheduleApt || !reschedDate) return;
    api<{ slots: string[] }>(
      `/api/appointments/slots?shopId=${rescheduleApt.shop_id}&barberId=${rescheduleApt.barber_id}&date=${reschedDate}&durationMin=${rescheduleApt.duration_min}&allowPast=true`
    )
      .then((r) => {
        setReschedSlots(r.slots);
        setReschedSelected(r.slots[0] || '');
      })
      .catch(() => setReschedSlots([]));
  }, [rescheduleApt, reschedDate]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api<{
        whatsapp?: { customerWa?: { sent: boolean; waMeUrl: string } };
      }>('/api/appointments', {
        method: 'POST',
        body: {
          shop_id: form.shop_id,
          barber_id: form.barber_id,
          service_id: form.service_id || null,
          start_time: form.start_time,
          customer_name: form.customer_name,
          customer_phone: form.customer_phone,
          notes: form.notes,
          send_whatsapp: form.send_whatsapp,
        },
      });
      setNewModal(false);
      await loadData();
      const waSent = res.whatsapp?.customerWa?.sent;
      showToast(
        'Agendamento criado!',
        waSent
          ? 'Confirmação enviada automaticamente no WhatsApp do cliente e barbeiro notificado.'
          : 'Salvo na agenda! Use o botão WhatsApp no cartão para enviar se o QR não estiver pareado.'
      );
    } catch (err) {
      showToast('Erro', err instanceof Error ? err.message : 'Não foi possível agendar');
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async () => {
    if (!checkoutApt) return;
    await api(`/api/appointments/${checkoutApt.id}/status`, {
      method: 'PATCH',
      body: { status: 'COMPLETED', payment_method: paymentMethod },
    });
    setCheckoutApt(null);
    showToast('Atendimento concluído', 'Receita e comissão registradas no financeiro.');
    loadData();
  };

  const handleCancel = async () => {
    if (!cancelApt) return;
    await api(`/api/appointments/${cancelApt.id}/status`, {
      method: 'PATCH',
      body: { status: 'CANCELLED', cancel_reason: cancelReason || 'Cancelado pela barbearia' },
    });
    setCancelApt(null);
    setCancelReason('');
    showToast('Agendamento cancelado', 'Barbeiro notificado e horário liberado.');
    loadData();
  };

  const handleReschedule = async () => {
    if (!rescheduleApt || !reschedSelected) return;
    await api(`/api/appointments/${rescheduleApt.id}/reschedule`, {
      method: 'PATCH',
      body: { start_time: reschedSelected },
    });
    setRescheduleApt(null);
    showToast('Horário remarcado', 'Cliente e barbeiro foram atualizados.');
    loadData();
  };

  const handleResendWa = async (apt: Appt) => {
    const res = await api<{ sent: boolean; waMeUrl: string }>(`/api/appointments/${apt.id}/resend-whatsapp`, {
      method: 'POST',
    });
    if (res.sent) {
      showToast('WhatsApp enviado!', `Mensagem enviada automaticamente para ${apt.customer_name}.`);
    } else if (res.waMeUrl) {
      window.open(res.waMeUrl, '_blank');
      showToast('Abrindo WhatsApp', 'WhatsApp não pareado via QR Code — abrindo link pronto wa.me.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-zinc-100">Agenda Inteligente</h2>
          <p className="text-xs text-zinc-400">
            Sincronizada em tempo real entre PC, Web, Mobile e Calendário .ics dos barbeiros
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-zinc-800 bg-[#14141b] p-1">
            <button
              type="button"
              onClick={() => setDate((d) => addDaysIsoDate(d, viewMode === 'week' ? -7 : -1))}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent px-2 text-xs font-bold text-zinc-100 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setDate((d) => addDaysIsoDate(d, viewMode === 'week' ? 7 : 1))}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDate(todayIsoDate())}
            className="rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-amber-500/40"
          >
            Hoje
          </button>

          <div className="flex rounded-xl border border-zinc-800 bg-[#14141b] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`rounded-lg px-3 py-1 font-semibold ${viewMode === 'day' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'}`}
            >
              Dia
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1 font-semibold ${viewMode === 'week' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'}`}
            >
              7 Dias
            </button>
          </div>

          {user?.role !== 'BARBER' && (
            <select
              value={barberFilter}
              onChange={(e) => setBarberFilter(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-2 text-xs font-semibold text-zinc-200 focus:outline-none"
            >
              <option value="ALL">Todos os Barbeiros</option>
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" /> Agendar
          </button>
        </div>
      </div>

      {/* Appointments List */}
      {loading ? (
        <p className="py-12 text-center text-sm text-zinc-500">Carregando agenda...</p>
      ) : appointments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-[#12121a] py-14 text-center">
          <CalIcon className="mx-auto h-10 w-10 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-300">
            Sem agendamentos para {formatDateBr(date)}
            {viewMode === 'week' ? ` até ${formatDateBr(addDaysIsoDate(date, 6))}` : ''}.
          </p>
          <button
            type="button"
            onClick={openNewModal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950"
          >
            <Plus className="h-4 w-4" /> Criar primeiro agendamento
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {appointments.map((apt) => (
            <div
              key={apt.id}
              className={`rounded-2xl border bg-[#12121a] p-4 transition ${
                apt.status === 'CANCELLED' ? 'border-rose-500/25 opacity-75' : 'border-zinc-800/90 hover:border-zinc-700'
              }`}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="flex min-w-[74px] flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-center">
                    <span className="text-base font-black text-amber-400">{formatTimeBr(apt.start_time)}</span>
                    <span className="text-[10px] text-zinc-500">
                      {viewMode === 'week' ? formatDateBr(apt.start_time) : `${apt.duration_min} min`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-zinc-100">{apt.customer_name}</span>
                      <span
                        className="rounded-md px-2 py-0.5 text-[10px] font-extrabold text-zinc-950"
                        style={{ backgroundColor: apt.shop_color || '#f59e0b' }}
                      >
                        {apt.shop_name}
                      </span>
                      <StatusBadge status={apt.status} />
                    </div>
                    <p className="text-xs text-zinc-300">
                      <span className="font-semibold">{apt.service_name}</span> • Barbeiro:{' '}
                      <span className="text-amber-300">{apt.barber_name}</span> •{' '}
                      <span className="font-bold text-emerald-400">{formatBRL(apt.price_cents)}</span>
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      WhatsApp: {formatPhoneDisplay(apt.customer_phone)}
                      {apt.notes ? ` • Obs: ${apt.notes}` : ''}
                    </p>
                    {apt.status === 'CANCELLED' && apt.cancel_reason && (
                      <p className="mt-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300">
                        Motivo do cancelamento: <strong>{apt.cancel_reason}</strong>
                      </p>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {apt.status !== 'COMPLETED' && apt.status !== 'CANCELLED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutApt(apt);
                          setPaymentMethod('PIX');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Concluir
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleApt(apt);
                          setReschedDate(apt.start_time.slice(0, 10));
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Remarcar
                      </button>

                      <button
                        type="button"
                        onClick={() => setCancelApt(apt)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancelar
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleResendWa(apt)}
                    title="Enviar confirmação estruturada no WhatsApp"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500/10"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </button>

                  <a
                    href={apt.google_calendar_url}
                    target="_blank"
                    rel="noreferrer"
                    title="Adicionar ao Google Agenda"
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-sky-500/40 hover:text-sky-300"
                  >
                    <Clock className="h-3.5 w-3.5" /> Agenda
                  </a>

                  <a
                    href={`/a/${apt.public_token}`}
                    target="_blank"
                    rel="noreferrer"
                    title="Ver link de autoatendimento enviado ao cliente"
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-amber-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Novo Agendamento */}
      <Modal open={newModal} onClose={() => setNewModal(false)} title="Novo Agendamento" subtitle="Envia confirmação estruturada no WhatsApp e notifica o barbeiro">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Loja / Unidade</label>
              <select
                required
                value={form.shop_id}
                onChange={(e) => setForm({ ...form, shop_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Barbeiro</label>
              <select
                required
                value={form.barber_id}
                onChange={(e) => setForm({ ...form, barber_id: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              >
                {barbers
                  .filter((b) => !form.shop_id || b.role === 'ADMIN' || b.shopIds.includes(form.shop_id))
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Serviço ou Combo</label>
            <select
              required
              value={form.service_id}
              onChange={(e) => setForm({ ...form, service_id: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            >
              {services
                .filter((s) => !s.shop_id || s.shop_id === form.shop_id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatBRL(s.price_cents)} ({s.duration_min} min)
                  </option>
                ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Data</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Horário Livre</label>
              <select
                required
                value={form.start_time}
                onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              >
                {slots.length === 0 ? (
                  <option value="">Sem horários livres neste dia</option>
                ) : (
                  slots.map((s) => (
                    <option key={s} value={s}>
                      {formatTimeBr(s)}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Nome do Cliente</label>
              <input
                required
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                placeholder="Ex: Marcos Silva"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">WhatsApp do Cliente</label>
              <input
                required
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Observações (opcional)</label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Ex: Degradê navalhado na zero"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={form.send_whatsapp}
              onChange={(e) => setForm({ ...form, send_whatsapp: e.target.checked })}
              className="accent-amber-500"
            />
            Enviar confirmação estruturada com link Cancelar/Remarcar no WhatsApp
          </label>

          <button
            type="submit"
            disabled={submitting || !form.start_time}
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? 'Agendando...' : 'Confirmar Agendamento'}
          </button>
        </form>
      </Modal>

      {/* Modal: Concluir / Checkout */}
      <Modal open={Boolean(checkoutApt)} onClose={() => setCheckoutApt(null)} title="Concluir Atendimento & Receber">
        {checkoutApt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-sm">
              <p className="font-bold text-zinc-100">{checkoutApt.customer_name}</p>
              <p className="text-xs text-zinc-400">
                {checkoutApt.service_name} • {checkoutApt.shop_name} • Barbeiro: {checkoutApt.barber_name}
              </p>
              <p className="mt-2 text-xl font-black text-emerald-400">{formatBRL(checkoutApt.price_cents)}</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Forma de Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm"
              >
                <option value="PIX">PIX</option>
                <option value="CASH">Dinheiro</option>
                <option value="CREDIT">Cartão de Crédito</option>
                <option value="DEBIT">Cartão de Débito</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleComplete}
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              Confirmar Pagamento e Concluir
            </button>
          </div>
        )}
      </Modal>

      {/* Modal: Cancelar */}
      <Modal open={Boolean(cancelApt)} onClose={() => setCancelApt(null)} title="Cancelar Agendamento">
        {cancelApt && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400">
              Cancelar <strong>{cancelApt.service_name}</strong> de <strong>{cancelApt.customer_name}</strong> ({formatDateTimeBr(cancelApt.start_time)}).
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Motivo do cancelamento</label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex: Cliente avisou que teve imprevisto"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleCancel}
              className="w-full rounded-xl bg-rose-500 py-3 text-sm font-bold text-white hover:bg-rose-400"
            >
              Confirmar Cancelamento
            </button>
          </div>
        )}
      </Modal>

      {/* Modal: Remarcar */}
      <Modal open={Boolean(rescheduleApt)} onClose={() => setRescheduleApt(null)} title="Remarcar Horário">
        {rescheduleApt && (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400">
              Cliente: <strong>{rescheduleApt.customer_name}</strong> • {rescheduleApt.service_name}
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Nova Data</label>
              <input
                type="date"
                value={reschedDate}
                onChange={(e) => setReschedDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">Horários Disponíveis</label>
              <div className="grid grid-cols-4 gap-2">
                {reschedSlots.map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setReschedSelected(s)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      reschedSelected === s
                        ? 'border-amber-500 bg-amber-500 text-zinc-950'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-amber-500/40'
                    }`}
                  >
                    {formatTimeBr(s)}
                  </button>
                ))}
                {reschedSlots.length === 0 && (
                  <p className="col-span-4 text-xs text-zinc-500">Sem horários livres nesta data.</p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={!reschedSelected}
              onClick={handleReschedule}
              className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 disabled:opacity-50"
            >
              Salvar Novo Horário
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
