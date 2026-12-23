import React, { useEffect, useState } from 'react';
import { Copy, Plus, Store, Users, Check } from 'lucide-react';
import { api } from '../lib/api';
import { formatPhoneDisplay } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/Modal';

interface Shop {
  id: string;
  name: string;
  slug: string;
  phone: string;
  address: string;
  city: string;
  color: string;
  active: number;
}

interface TeamUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'ADMIN' | 'MANAGER' | 'BARBER';
  commission_rate: number;
  specialty: string;
  shopIds: string[];
  active: number;
}

export const ShopsTeam: React.FC = () => {
  const { user, refreshSession, showToast } = useAuth();
  const [shops, setShops] = useState<Shop[]>([]);
  const [team, setTeam] = useState<TeamUser[]>([]);
  const [copiedId, setCopiedId] = useState('');

  const [shopModal, setShopModal] = useState(false);
  const [shopForm, setShopForm] = useState({ id: '', name: '', phone: '', address: '', city: '', color: '#f59e0b' });

  const [userModal, setUserModal] = useState(false);
  const [userForm, setUserForm] = useState({
    id: '',
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'BARBER' as 'ADMIN' | 'MANAGER' | 'BARBER',
    commission_rate: 50,
    specialty: '',
    shopIds: [] as string[],
  });

  const load = () => {
    api<Shop[]>('/api/shops').then(setShops).catch(() => {});
    api<TeamUser[]>('/api/users').then(setTeam).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const saveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (shopForm.id) {
      await api(`/api/shops/${shopForm.id}`, { method: 'PUT', body: shopForm });
    } else {
      await api('/api/shops', { method: 'POST', body: shopForm });
    }
    setShopModal(false);
    showToast('Unidade salva!', `${shopForm.name} pronta para receber agendamentos.`);
    load();
    refreshSession();
  };

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name: userForm.name,
      email: userForm.email,
      phone: userForm.phone,
      role: userForm.role,
      commission_rate: Number(userForm.commission_rate),
      specialty: userForm.specialty,
      shopIds: userForm.shopIds,
    };
    if (userForm.password) payload.password = userForm.password;

    try {
      if (userForm.id) {
        await api(`/api/users/${userForm.id}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/users', { method: 'POST', body: payload });
      }
      setUserModal(false);
      showToast('Profissional salvo!', `${userForm.name} atualizado na equipe.`);
      load();
    } catch (err) {
      showToast('Erro', err instanceof Error ? err.message : 'Falha ao salvar');
    }
  };

  const toggleShopOnUser = (shopId: string) => {
    setUserForm((f) => ({
      ...f,
      shopIds: f.shopIds.includes(shopId) ? f.shopIds.filter((x) => x !== shopId) : [...f.shopIds, shopId],
    }));
  };

  const copyBookingLink = (shop: Shop) => {
    const url = `${window.location.origin}/agendar/${shop.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(shop.id);
    showToast('Link copiado!', url);
    setTimeout(() => setCopiedId(''), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Multi-Shop Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-extrabold text-zinc-100">
              <Store className="h-6 w-6 text-amber-400" /> Unidades / Lojas
            </h2>
            <p className="text-xs text-zinc-400">
              Cada loja tem agenda, endereço e link de agendamento próprios — sem misturar atendimentos
            </p>
          </div>
          {user?.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => {
                setShopForm({ id: '', name: '', phone: '', address: '', city: '', color: '#38bdf8' });
                setShopModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950"
            >
              <Plus className="h-4 w-4" /> Nova Loja / Filial
            </button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {shops.map((s) => (
            <div key={s.id} className="rounded-2xl border border-zinc-800 bg-[#12121a] p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: s.color }} />
                  <div>
                    <h3 className="text-base font-bold text-zinc-100">{s.name}</h3>
                    <p className="text-xs text-zinc-400">{s.address || 'Sem endereço cadastrado'}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShopForm({
                      id: s.id,
                      name: s.name,
                      phone: s.phone || '',
                      address: s.address || '',
                      city: s.city || '',
                      color: s.color || '#f59e0b',
                    });
                    setShopModal(true);
                  }}
                  className="text-xs font-semibold text-amber-400 hover:underline"
                >
                  Editar
                </button>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3 text-xs">
                <span className="text-zinc-500">Slug: /agendar/{s.slug}</span>
                <button
                  type="button"
                  onClick={() => copyBookingLink(s)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-amber-500/40"
                >
                  {copiedId === s.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  Copiar Link da Loja
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Team Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-extrabold text-zinc-100">
              <Users className="h-6 w-6 text-amber-400" /> Equipe & Barbeiros
            </h2>
            <p className="text-xs text-zinc-400">
              Vincule cada barbeiro às lojas em que atende e cadastre o WhatsApp para receber notificações automáticas
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setUserForm({
                id: '',
                name: '',
                email: '',
                password: '',
                phone: '',
                role: 'BARBER',
                commission_rate: 50,
                specialty: '',
                shopIds: shops[0] ? [shops[0].id] : [],
              });
              setUserModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950"
          >
            <Plus className="h-4 w-4" /> Novo Profissional
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {team.map((u) => (
            <div key={u.id} className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                    {u.role === 'ADMIN' ? 'Admin (Todas)' : u.role === 'MANAGER' ? 'Gerente' : 'Barbeiro'}
                  </span>
                  <h3 className="mt-1.5 text-sm font-bold text-zinc-100">{u.name}</h3>
                  <p className="text-xs text-zinc-400">{u.email}</p>
                  <p className="text-xs text-zinc-500">WhatsApp: {formatPhoneDisplay(u.phone) || 'Não informado'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserForm({
                      id: u.id,
                      name: u.name,
                      email: u.email,
                      password: '',
                      phone: u.phone || '',
                      role: u.role,
                      commission_rate: u.commission_rate,
                      specialty: u.specialty || '',
                      shopIds: u.shopIds || [],
                    });
                    setUserModal(true);
                  }}
                  className="text-xs text-amber-400 hover:underline"
                >
                  Editar
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-800 pt-3">
                {u.role === 'ADMIN' ? (
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
                    Acesso a todas as lojas
                  </span>
                ) : (
                  u.shopIds.map((sid) => {
                    const sh = shops.find((x) => x.id === sid);
                    return sh ? (
                      <span
                        key={sid}
                        className="rounded-md px-2 py-0.5 text-[10px] font-bold text-zinc-950"
                        style={{ backgroundColor: sh.color }}
                      >
                        {sh.name}
                      </span>
                    ) : null;
                  })
                )}
              </div>
              <p className="mt-2 text-[11px] text-zinc-500">Comissão padrão: {u.commission_rate}%</p>
            </div>
          ))}
        </div>
      </section>

      {/* Shop Modal */}
      <Modal open={shopModal} onClose={() => setShopModal(false)} title={shopForm.id ? 'Editar Unidade' : 'Nova Unidade / Loja'}>
        <form onSubmit={saveShop} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Nome da Unidade</label>
            <input required value={shopForm.name} onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })} placeholder="Ex: Unidade Shopping" className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Endereço Completo</label>
            <input value={shopForm.address} onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">WhatsApp da Unidade</label>
              <input value={shopForm.phone} onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Cor da Etiqueta</label>
              <input type="color" value={shopForm.color} onChange={(e) => setShopForm({ ...shopForm, color: e.target.value })} className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 p-1" />
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
            Salvar Loja
          </button>
        </form>
      </Modal>

      {/* User Modal */}
      <Modal open={userModal} onClose={() => setUserModal(false)} title={userForm.id ? 'Editar Profissional' : 'Novo Profissional'}>
        <form onSubmit={saveUser} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Nome</label>
            <input required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">E-mail (login)</label>
              <input required type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Senha {userForm.id ? '(opcional)' : '(mín. 6)'}
              </label>
              <input required={!userForm.id} minLength={6} type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">WhatsApp (alertas de agenda)</label>
              <input value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} placeholder="(11) 99999-9999" className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Comissão (%)</label>
              <input type="number" min={0} max={100} value={userForm.commission_rate} onChange={(e) => setUserForm({ ...userForm, commission_rate: Number(e.target.value) })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Perfil de Acesso</label>
            <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value as any })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
              <option value="BARBER">Barbeiro (vê apenas sua agenda)</option>
              <option value="MANAGER">Gerente (gerencia lojas vinculadas)</option>
              {user?.role === 'ADMIN' && <option value="ADMIN">Admin / Dono (acesso total a todas as lojas)</option>}
            </select>
          </div>
          {userForm.role !== 'ADMIN' && (
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Lojas onde atende</label>
              <div className="flex flex-wrap gap-2">
                {shops.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => toggleShopOnUser(s.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      userForm.shopIds.includes(s.id)
                        ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
            Salvar Profissional
          </button>
        </form>
      </Modal>
    </div>
  );
};
