import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Scissors,
  User,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatBRL, formatDateTimeBr, formatTimeBr, todayIsoDate } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

interface PublicAppointmentData {
  businessName: string;
  googleCalendarUrl: string;
  icsDownloadUrl: string;
  appointment: {
    id: string;
    shop_id: string;
    shop_name: string;
    shop_address: string;
    shop_color: string;
    barber_id: string;
    barber_name: string;
    customer_name: string;
    service_id: string | null;
    service_name: string;
    start_time: string;
    duration_min: number;
    price_cents: number;
    status: string;
    cancel_reason: string;
  };
}

const QUICK_REASONS = [
  'Imprevisto pessoal',
  'Problema de saúde',
  'Atraso / trânsito',
  'Horário não serve mais',
  'Vou remarcar para outro dia',
];

export const PublicAppointment: React.FC = () => {
  const { token } = useParams();
  const [data, setData] = useState<PublicAppointmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'view' | 'cancel' | 'reschedule'>('view');
  const [reason, setReason] = useState('');
  const [newDate, setNewDate] = useState(todayIsoDate());
  const [slots, setSlots] = useState<Array<{ start_time: string }>>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const load = () => {
    setLoading(true);
    api<PublicAppointmentData>(`/api/public/appointment/${token}`, { auth: false })
      .then((res) => {
        setData(res);
        setNewDate(res.appointment.start_time.slice(0, 10));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Link inválido'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [token]);

  useEffect(() => {
    if (mode !== 'reschedule' || !data) return;
    const a = data.appointment;
    api<{ slots: Array<{ start_time: string }> }>(
      `/api/public/slots?shopId=${a.shop_id}&barberId=${a.barber_id}&durationMin=${a.duration_min}&date=${newDate}`,
      { auth: false }
    )
      .then((r) => {
        setSlots(r.slots);
        setSelectedSlot(r.slots[0]?.start_time || '');
      })
      .catch(() => setSlots([]));
  }, [mode, newDate, data]);

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/public/appointment/${token}/cancel`, {
        method: 'POST',
        auth: false,
        body: { reason: reason.trim() },
      });
      setFeedback('Agendamento cancelado! O barbeiro foi notificado imediatamente com o motivo informado.');
      setMode('view');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cancelar');
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = async () => {
    if (!selectedSlot) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/public/appointment/${token}/reschedule`, {
        method: 'POST',
        auth: false,
        body: { start_time: selectedSlot },
      });
      setFeedback('Horário remarcado com sucesso! O barbeiro já foi notificado e enviamos a nova confirmação no WhatsApp.');
      setMode('view');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao remarcar');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] text-sm text-zinc-400">
        Carregando seu agendamento...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] p-4 text-center">
        <div className="max-w-md rounded-2xl border border-zinc-800 bg-[#12121a] p-6">
          <XCircle className="mx-auto h-10 w-10 text-rose-400" />
          <p className="mt-3 text-sm text-zinc-200">{error || 'Agendamento não encontrado.'}</p>
        </div>
      </div>
    );
  }

  const apt = data.appointment;
  const canModify = apt.status !== 'COMPLETED' && apt.status !== 'CANCELLED';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] p-4">
      <div className="w-full max-w-lg space-y-5 rounded-3xl border border-zinc-800 bg-[#12121a] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950">
              <Scissors className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-black text-amber-400 uppercase">{data.businessName}</h1>
              <p className="text-xs text-zinc-400">Autoatendimento do Cliente</p>
            </div>
          </div>
          <StatusBadge status={apt.status} />
        </div>

        {feedback && (
          <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>
        )}

        {/* Appointment Details Card */}
        <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Olá, {apt.customer_name}</span>
            <span className="text-base font-black text-emerald-400">{formatBRL(apt.price_cents)}</span>
          </div>
          <p className="text-lg font-extrabold text-zinc-100">{apt.service_name}</p>

          <div className="space-y-1.5 text-xs text-zinc-300">
            <p className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-400" />
              <strong>{formatDateTimeBr(apt.start_time)}</strong> ({apt.duration_min} min)
            </p>
            <p className="flex items-center gap-2">
              <User className="h-4 w-4 text-amber-400" /> Barbeiro: <strong>{apt.barber_name}</strong>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-amber-400" /> {apt.shop_name}
              {apt.shop_address ? ` — ${apt.shop_address}` : ''}
            </p>
          </div>

          {apt.status === 'CANCELLED' && apt.cancel_reason && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              Motivo do cancelamento: <strong>{apt.cancel_reason}</strong>
            </p>
          )}
        </div>

        {/* Action Views */}
        {mode === 'view' && (
          <div className="space-y-2.5">
            {canModify && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('reschedule')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-3 text-xs font-bold text-zinc-950 hover:bg-amber-400"
                >
                  <RefreshCw className="h-4 w-4" /> Remarcar Horário
                </button>
                <button
                  type="button"
                  onClick={() => setMode('cancel')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 py-3 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                >
                  <XCircle className="h-4 w-4" /> Cancelar
                </button>
              </div>
            )}

            {apt.status === 'CANCELLED' && (
              <button
                type="button"
                onClick={() => setMode('reschedule')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-3 text-xs font-bold text-zinc-950"
              >
                <RefreshCw className="h-4 w-4" /> Escolher Novo Horário
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={data.googleCalendarUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/40"
              >
                <CalendarPlus className="h-4 w-4 text-sky-400" /> Google Agenda
              </a>
              <a
                href={data.icsDownloadUrl}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/40"
              >
                <CalendarPlus className="h-4 w-4 text-amber-400" /> Apple / .ICS
              </a>
            </div>
          </div>
        )}

        {/* Cancel Flow with Reason */}
        {mode === 'cancel' && (
          <form onSubmit={handleCancel} className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
            <h2 className="text-sm font-bold text-rose-300">Por que deseja cancelar?</h2>
            <p className="text-xs text-zinc-400">O motivo será enviado ao barbeiro para liberar o horário.</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => setReason(r)}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${
                    reason === r
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Escreva ou ajuste o motivo do cancelamento..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('view')}
                className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs text-zinc-300"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={busy || !reason.trim()}
                className="flex-1 rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? 'Cancelando...' : 'Confirmar Cancelamento e Avisar Barbeiro'}
              </button>
            </div>
          </form>
        )}

        {/* Reschedule Flow */}
        {mode === 'reschedule' && (
          <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <h2 className="text-sm font-bold text-amber-300">Escolha a nova data e horário</h2>
            <input
              type="date"
              min={todayIsoDate()}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-4 gap-2">
              {slots.map((s) => (
                <button
                  type="button"
                  key={s.start_time}
                  onClick={() => setSelectedSlot(s.start_time)}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                    selectedSlot === s.start_time
                      ? 'border-amber-500 bg-amber-500 text-zinc-950'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-200'
                  }`}
                >
                  <Clock className="h-3 w-3" /> {formatTimeBr(s.start_time)}
                </button>
              ))}
              {slots.length === 0 && (
                <p className="col-span-4 text-center text-xs text-zinc-500">Sem horários livres neste dia.</p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('view')}
                className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs text-zinc-300"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busy || !selectedSlot}
                onClick={handleReschedule}
                className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-zinc-950 disabled:opacity-50"
              >
                {busy ? 'Remarcando...' : 'Confirmar Remarcação'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
