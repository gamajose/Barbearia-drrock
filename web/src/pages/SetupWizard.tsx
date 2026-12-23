import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Scissors, CheckCircle2, Sparkles, Store, UserCheck } from 'lucide-react';
import { api, setStoredToken } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';

export const SetupWizard: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    businessName: 'Barbearia Dr. Rock',
    shopName: 'Unidade Matriz',
    shopAddress: '',
    shopPhone: '',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    ownerPassword: '',
    loadDemo: true,
  });

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api<{ token: string }>('/api/setup/init', {
        method: 'POST',
        body: form,
        auth: false,
      });
      setStoredToken(res.token);
      await refreshSession();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar sistema');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b0b0f] p-4">
      <div className="w-full max-w-xl rounded-3xl border border-zinc-800 bg-[#12121a] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 shadow-lg shadow-amber-500/20">
            <Scissors className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-amber-400">BARBEARIA DR. ROCK v2.0</h1>
            <p className="text-xs text-zinc-400">Configuração inicial 100% local — leva menos de 1 minuto</p>
          </div>
        </div>

        {/* Stepper */}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              step === 1
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400'
            }`}
          >
            <Store className="h-4 w-4" /> 1. Sua Barbearia & Loja
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              step === 2
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-400'
            }`}
          >
            <UserCheck className="h-4 w-4" /> 2. Conta do Dono (Admin)
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleFinish} className="mt-6 space-y-4">
          {step === 1 ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Nome da Rede / Barbearia</label>
                <input
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                  placeholder="Ex: Barbearia Dr. Rock"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Nome da 1ª Unidade (Loja 1)</label>
                <input
                  required
                  value={form.shopName}
                  onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                  placeholder="Ex: Unidade Centro"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">WhatsApp da Loja</label>
                  <input
                    value={form.shopPhone}
                    onChange={(e) => setForm({ ...form, shopPhone: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                    placeholder="(11) 99999-9999"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">Endereço</label>
                  <input
                    value={form.shopAddress}
                    onChange={(e) => setForm({ ...form, shopAddress: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                    placeholder="Rua Exemplo, 123"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-2 w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400"
              >
                Continuar →
              </button>
            </>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">Seu Nome</label>
                  <input
                    required
                    value={form.ownerName}
                    onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                    placeholder="Ex: José Gama"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">Seu WhatsApp (para alertas)</label>
                  <input
                    value={form.ownerPhone}
                    onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                    placeholder="(11) 99999-9999"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">E-mail de acesso (Admin)</label>
                <input
                  required
                  type="email"
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                  placeholder="dono@suabarbearia.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">Senha (mínimo 6 caracteres)</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={form.ownerPassword}
                  onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
                  placeholder="••••••••"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                <input
                  type="checkbox"
                  checked={form.loadDemo}
                  onChange={(e) => setForm({ ...form, loadDemo: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-amber-500"
                />
                <div className="text-xs">
                  <span className="flex items-center gap-1 font-semibold text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" /> Carregar dados de exemplo multi-loja
                  </span>
                  <p className="mt-0.5 text-zinc-400">
                    Cria 2 lojas, 2 barbeiros extras, clientes e agendamentos de exemplo para você testar tudo agora (você pode editar ou apagar depois).
                  </p>
                </div>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-zinc-700 px-4 py-3 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? 'Preparando barbearia...' : 'Concluir e Abrir Sistema'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
