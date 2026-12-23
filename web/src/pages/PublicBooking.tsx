import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, MapPin, Scissors, Sparkles, User } from 'lucide-react';
import { api } from '../lib/api';
import { formatBRL, formatTimeBr, todayIsoDate } from '../lib/format';

interface PublicInfo {
  businessName: string;
  shops: Array<{ id: string; name: string; slug: string; address: string; color: string }>;
  services: Array<{
    id: string;
    shop_id: string | null;
    name: string;
    description: string;
    category: string;
    is_combo: number;
    duration_min: number;
    price_cents: number;
  }>;
  barbers: Array<{ id: string; name: string; specialty: string; role: string; shopIds: string[] }>;
}

export const PublicBooking: React.FC = () => {
  const { slug } = useParams();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [shopId, setShopId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [barberId, setBarberId] = useState('ANY');
  const [date, setDate] = useState(todayIsoDate());
  const [slots, setSlots] = useState<Array<{ start_time: string; suggested_barber_id: string }>>([]);
  const [selectedSlot, setSelectedSlot] = useState<{ start_time: string; suggested_barber_id: string } | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{ publicToken: string; managePath: string } | null>(null);

  useEffect(() => {
    const qs = slug ? `?slug=${encodeURIComponent(slug)}` : '';
    api<PublicInfo>(`/api/public/info${qs}`, { auth: false }).then((res) => {
      setInfo(res);
      if (res.shops.length > 0) setShopId(res.shops[0].id);
      if (res.services.length > 0) setServiceId(res.services[0].id);
    });
  }, [slug]);

  useEffect(() => {
    if (!shopId || !serviceId || !date) return;
    api<{ slots: Array<{ start_time: string; suggested_barber_id: string }> }>(
      `/api/public/slots?shopId=${shopId}&barberId=${barberId}&serviceId=${serviceId}&date=${date}`,
      { auth: false }
    )
      .then((res) => {
        setSlots(res.slots);
        setSelectedSlot(res.slots[0] || null);
      })
      .catch(() => setSlots([]));
  }, [shopId, barberId, serviceId, date]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api<{ publicToken: string; managePath: string }>('/api/public/book', {
        method: 'POST',
        auth: false,
        body: {
          shop_id: shopId,
          barber_id: barberId === 'ANY' ? selectedSlot.suggested_barber_id : barberId,
          service_id: serviceId,
          start_time: selectedSlot.start_time,
          customer_name: name,
          customer_phone: phone,
          notes,
        },
      });
      setConfirmed(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao concluir agendamento');
    } finally {
      setSubmitting(false);
    }
  };

  if (!info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] text-sm text-zinc-400">
        Carregando agenda da barbearia...
      </div>
    );
  }

  if (confirmed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] p-4">
        <div className="w-full max-w-md rounded-3xl border border-emerald-500/30 bg-[#12121a] p-7 text-center shadow-2xl">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
          <h1 className="mt-4 text-2xl font-black text-zinc-100">Horário Confirmado! 🤘</h1>
          <p className="mt-2 text-xs text-zinc-400">
            Enviamos o resumo completo no seu WhatsApp com o link para cancelar ou remarcar se precisar.
          </p>
          <div className="mt-6 space-y-2.5">
            <Link
              to={confirmed.managePath}
              className="block w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400"
            >
              Ver Cartão / Adicionar ao Calendário
            </Link>
            <button
              type="button"
              onClick={() => setConfirmed(null)}
              className="w-full rounded-xl border border-zinc-700 py-2.5 text-xs font-semibold text-zinc-300"
            >
              Fazer outro agendamento
            </button>
          </div>
        </div>
      </div>
    );
  }

  const shopBarbers = info.barbers.filter((b) => b.role === 'ADMIN' || b.shopIds.includes(shopId));
  const shopServices = info.services.filter((s) => !s.shop_id || s.shop_id === shopId);

  return (
    <div className="min-h-screen bg-[#0b0b0f] px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950">
              <Scissors className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-wide text-amber-400 uppercase">{info.businessName}</h1>
              <p className="text-xs text-zinc-400">Agendamento Online em 30 segundos</p>
            </div>
          </div>
          <Link to="/login" className="text-xs text-zinc-500 hover:text-amber-400">
            Sou da equipe
          </Link>
        </div>

        <form onSubmit={handleBook} className="space-y-6 rounded-3xl border border-zinc-800 bg-[#12121a] p-5 sm:p-7">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* 1. Unidade */}
          {info.shops.length > 1 && (
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-amber-400">
                1. Escolha a Unidade
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {info.shops.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => {
                      setShopId(s.id);
                      setBarberId('ANY');
                    }}
                    className={`rounded-2xl border p-3.5 text-left transition ${
                      shopId === s.id
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                    }`}
                  >
                    <p className="text-sm font-bold text-zinc-100">{s.name}</p>
                    {s.address && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-400">
                        <MapPin className="h-3 w-3" /> {s.address}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2. Serviço */}
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-amber-400">
              {info.shops.length > 1 ? '2.' : '1.'} Escolha o Serviço ou Combo
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {shopServices.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => setServiceId(s.id)}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                    serviceId === s.id
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    {s.is_combo === 1 && (
                      <span className="mb-1 inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <Sparkles className="h-2.5 w-2.5" /> COMBO
                      </span>
                    )}
                    <p className="text-sm font-bold text-zinc-100">{s.name}</p>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-zinc-500">{s.duration_min} min</span>
                    <span className="font-black text-emerald-400">{formatBRL(s.price_cents)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Barbeiro */}
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-amber-400">
              Escolha o Barbeiro
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBarberId('ANY')}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  barberId === 'ANY' ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                }`}
              >
                <User className="h-3.5 w-3.5" /> Qualquer disponível
              </button>
              {shopBarbers.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  onClick={() => setBarberId(b.id)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                    barberId === b.id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Data e Horário */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-amber-400">
              Data e Horário Livre
            </label>
            <input
              type="date"
              min={todayIsoDate()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm sm:w-56"
            />
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {slots.map((s) => (
                <button
                  type="button"
                  key={s.start_time}
                  onClick={() => setSelectedSlot(s)}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                    selectedSlot?.start_time === s.start_time
                      ? 'border-amber-500 bg-amber-500 text-zinc-950'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-amber-500/40'
                  }`}
                >
                  <Clock className="h-3 w-3" /> {formatTimeBr(s.start_time)}
                </button>
              ))}
              {slots.length === 0 && (
                <p className="col-span-full rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
                  Sem horários disponíveis nesta data. Tente outro dia!
                </p>
              )}
            </div>
          </div>

          {/* 5. Seus Dados */}
          <div className="space-y-3 border-t border-zinc-800 pt-5">
            <label className="block text-xs font-bold uppercase tracking-wider text-amber-400">Seus Dados</label>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome completo"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm"
              />
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Seu WhatsApp (DDD + número)"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Alguma observação? (opcional)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedSlot}
            className="w-full rounded-2xl bg-amber-500 py-3.5 text-sm font-black text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? 'Confirmando...' : 'Confirmar Agendamento'}
          </button>
        </form>
      </div>
    </div>
  );
};
