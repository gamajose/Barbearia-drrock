import React, { useEffect, useState } from 'react';
import { Package, Plus, Scissors, ShoppingBag, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatBRL, parseMoneyToCents } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { Modal } from '../components/Modal';

interface ServiceItem {
  id: string;
  shop_id: string | null;
  name: string;
  description: string;
  category: string;
  is_combo: number;
  duration_min: number;
  price_cents: number;
}

interface ProductItem {
  id: string;
  shop_id: string | null;
  name: string;
  brand: string;
  sku: string;
  price_cents: number;
  cost_cents: number;
  stock_qty: number;
  min_stock: number;
  commission_rate: number;
}

export const Catalog: React.FC = () => {
  const { shops, selectedShopId, showToast } = useAuth();
  const [tab, setTab] = useState<'services' | 'products'>('services');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);

  const [svcModal, setSvcModal] = useState(false);
  const [svcForm, setSvcForm] = useState({
    id: '',
    name: '',
    description: '',
    category: 'Corte',
    is_combo: false,
    duration_min: 30,
    price: '50,00',
    shop_id: '',
  });

  const [prdModal, setPrdModal] = useState(false);
  const [prdForm, setPrdForm] = useState({
    id: '',
    name: '',
    brand: '',
    sku: '',
    price: '45,00',
    cost: '20,00',
    stock_qty: 10,
    commission_rate: 10,
    shop_id: '',
  });

  const [sellProduct, setSellProduct] = useState<ProductItem | null>(null);
  const [sellQty, setSellQty] = useState(1);
  const [sellShopId, setSellShopId] = useState('');
  const [sellPayment, setSellPayment] = useState('PIX');

  const load = () => {
    const qs = selectedShopId !== 'ALL' ? `?shopId=${selectedShopId}` : '';
    api<ServiceItem[]>(`/api/catalog/services${qs}`).then(setServices).catch(() => {});
    api<ProductItem[]>(`/api/catalog/products${qs}`).then(setProducts).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [selectedShopId]);

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: svcForm.name,
      description: svcForm.description,
      category: svcForm.category,
      is_combo: svcForm.is_combo,
      duration_min: Number(svcForm.duration_min),
      price_cents: parseMoneyToCents(svcForm.price),
      shop_id: svcForm.shop_id || null,
    };
    if (svcForm.id) {
      await api(`/api/catalog/services/${svcForm.id}`, { method: 'PUT', body });
    } else {
      await api('/api/catalog/services', { method: 'POST', body });
    }
    setSvcModal(false);
    showToast('Serviço salvo', svcForm.name);
    load();
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: prdForm.name,
      brand: prdForm.brand,
      sku: prdForm.sku,
      price_cents: parseMoneyToCents(prdForm.price),
      cost_cents: parseMoneyToCents(prdForm.cost),
      stock_qty: Number(prdForm.stock_qty),
      commission_rate: Number(prdForm.commission_rate),
      shop_id: prdForm.shop_id || null,
    };
    if (prdForm.id) {
      await api(`/api/catalog/products/${prdForm.id}`, { method: 'PUT', body });
    } else {
      await api('/api/catalog/products', { method: 'POST', body });
    }
    setPrdModal(false);
    showToast('Produto salvo', prdForm.name);
    load();
  };

  const handleSell = async () => {
    if (!sellProduct) return;
    try {
      await api(`/api/catalog/products/${sellProduct.id}/sell`, {
        method: 'POST',
        body: {
          shop_id: sellShopId || shops[0]?.id,
          quantity: sellQty,
          payment_method: sellPayment,
        },
      });
      setSellProduct(null);
      showToast('Venda registrada!', `${sellQty}x ${sellProduct.name} lançado no caixa.`);
      load();
    } catch (err) {
      showToast('Erro', err instanceof Error ? err.message : 'Falha na venda');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-zinc-100">Serviços, Combos & Produtos</h2>
          <p className="text-xs text-zinc-400">Catálogo por unidade, pacotes promocionais e controle de estoque</p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setSvcForm({ id: '', name: '', description: '', category: 'Corte', is_combo: false, duration_min: 30, price: '50,00', shop_id: '' });
              setSvcModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
          >
            <Plus className="h-4 w-4" /> Novo Serviço / Combo
          </button>
          <button
            type="button"
            onClick={() => {
              setPrdForm({ id: '', name: '', brand: '', sku: '', price: '45,00', cost: '20,00', stock_qty: 10, commission_rate: 10, shop_id: '' });
              setPrdModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:border-amber-500/40"
          >
            <Plus className="h-4 w-4" /> Novo Produto
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('services')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold ${
            tab === 'services' ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-[#14141b] text-zinc-400'
          }`}
        >
          <Scissors className="h-3.5 w-3.5" /> Serviços & Combos ({services.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold ${
            tab === 'products' ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-[#14141b] text-zinc-400'
          }`}
        >
          <Package className="h-3.5 w-3.5" /> Produtos & Estoque ({products.length})
        </button>
      </div>

      {tab === 'services' ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <div key={s.id} className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    {s.is_combo === 1 && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <Sparkles className="h-3 w-3" /> COMBO
                      </span>
                    )}
                    <span className="text-[11px] text-zinc-500">{s.category}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-zinc-100">{s.name}</h3>
                </div>
                <span className="text-base font-black text-emerald-400">{formatBRL(s.price_cents)}</span>
              </div>
              {s.description && <p className="mt-1.5 text-xs text-zinc-400">{s.description}</p>}
              <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                <span>⏱ {s.duration_min} min</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSvcForm({
                        id: s.id,
                        name: s.name,
                        description: s.description || '',
                        category: s.category,
                        is_combo: s.is_combo === 1,
                        duration_min: s.duration_min,
                        price: (s.price_cents / 100).toFixed(2).replace('.', ','),
                        shop_id: s.shop_id || '',
                      });
                      setSvcModal(true);
                    }}
                    className="text-amber-400 hover:underline"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api(`/api/catalog/services/${s.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <div key={p.id} className="rounded-2xl border border-zinc-800 bg-[#12121a] p-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] text-zinc-500">{p.brand || 'Produto'}</span>
                  <h3 className="text-sm font-bold text-zinc-100">{p.name}</h3>
                </div>
                <span className="text-base font-black text-emerald-400">{formatBRL(p.price_cents)}</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className={p.stock_qty <= p.min_stock ? 'font-bold text-rose-400' : 'text-zinc-400'}>
                  Estoque: {p.stock_qty} un.
                </span>
                <span className="text-zinc-500">Comissão: {p.commission_rate}%</span>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setSellProduct(p);
                    setSellQty(1);
                    setSellShopId(selectedShopId !== 'ALL' ? selectedShopId : shops[0]?.id || '');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  <ShoppingBag className="h-3.5 w-3.5" /> Vender
                </button>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPrdForm({
                        id: p.id,
                        name: p.name,
                        brand: p.brand || '',
                        sku: p.sku || '',
                        price: (p.price_cents / 100).toFixed(2).replace('.', ','),
                        cost: (p.cost_cents / 100).toFixed(2).replace('.', ','),
                        stock_qty: p.stock_qty,
                        commission_rate: p.commission_rate,
                        shop_id: p.shop_id || '',
                      });
                      setPrdModal(true);
                    }}
                    className="text-amber-400 hover:underline"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api(`/api/catalog/products/${p.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Service Modal */}
      <Modal open={svcModal} onClose={() => setSvcModal(false)} title={svcForm.id ? 'Editar Serviço' : 'Novo Serviço / Combo'}>
        <form onSubmit={saveService} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Nome</label>
            <input required value={svcForm.name} onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Preço (R$)</label>
              <input required value={svcForm.price} onChange={(e) => setSvcForm({ ...svcForm, price: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Duração (min)</label>
              <input required type="number" min={5} value={svcForm.duration_min} onChange={(e) => setSvcForm({ ...svcForm, duration_min: Number(e.target.value) })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Categoria</label>
              <select value={svcForm.category} onChange={(e) => setSvcForm({ ...svcForm, category: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <option>Corte</option>
                <option>Barba</option>
                <option>Combo</option>
                <option>Tratamento</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Disponível em</label>
              <select value={svcForm.shop_id} onChange={(e) => setSvcForm({ ...svcForm, shop_id: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <option value="">Todas as lojas</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input type="checkbox" checked={svcForm.is_combo} onChange={(e) => setSvcForm({ ...svcForm, is_combo: e.target.checked })} className="accent-amber-500" />
            Destacar como Combo Promocional
          </label>
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
            Salvar Serviço
          </button>
        </form>
      </Modal>

      {/* Product Modal */}
      <Modal open={prdModal} onClose={() => setPrdModal(false)} title={prdForm.id ? 'Editar Produto' : 'Novo Produto'}>
        <form onSubmit={saveProduct} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Nome do Produto</label>
            <input required value={prdForm.name} onChange={(e) => setPrdForm({ ...prdForm, name: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Marca</label>
              <input value={prdForm.brand} onChange={(e) => setPrdForm({ ...prdForm, brand: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Preço Venda (R$)</label>
              <input required value={prdForm.price} onChange={(e) => setPrdForm({ ...prdForm, price: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Custo (R$)</label>
              <input value={prdForm.cost} onChange={(e) => setPrdForm({ ...prdForm, cost: e.target.value })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Estoque</label>
              <input type="number" min={0} value={prdForm.stock_qty} onChange={(e) => setPrdForm({ ...prdForm, stock_qty: Number(e.target.value) })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Comissão (%)</label>
              <input type="number" min={0} max={100} value={prdForm.commission_rate} onChange={(e) => setPrdForm({ ...prdForm, commission_rate: Number(e.target.value) })} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950">
            Salvar Produto
          </button>
        </form>
      </Modal>

      {/* Sell Product Modal */}
      <Modal open={Boolean(sellProduct)} onClose={() => setSellProduct(null)} title="Registrar Venda de Produto">
        {sellProduct && (
          <div className="space-y-4">
            <p className="text-sm font-bold text-zinc-100">{sellProduct.name} ({formatBRL(sellProduct.price_cents)})</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Quantidade</label>
                <input type="number" min={1} max={sellProduct.stock_qty} value={sellQty} onChange={(e) => setSellQty(Number(e.target.value))} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Pagamento</label>
                <select value={sellPayment} onChange={(e) => setSellPayment(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                  <option value="PIX">PIX</option>
                  <option value="CASH">Dinheiro</option>
                  <option value="CREDIT">Crédito</option>
                  <option value="DEBIT">Débito</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Unidade</label>
              <select value={sellShopId} onChange={(e) => setSellShopId(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <p className="text-right text-lg font-black text-emerald-400">
              Total: {formatBRL(sellProduct.price_cents * sellQty)}
            </p>
            <button type="button" onClick={handleSell} className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950">
              Confirmar Venda
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
