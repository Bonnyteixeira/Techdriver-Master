import React, { useState, useEffect } from 'react';
import { Tag, Plus, Zap, Bike, Package, Briefcase, Calendar, ToggleLeft, ToggleRight, Trash2, RefreshCw } from 'lucide-react';
import { serviceCategoriesService, ServiceCategory, ServiceType } from '../../../services/service-categories.service';
import { useAuth } from '../../../contexts/AuthContext';

const TYPE_CONFIG: Record<ServiceType, { label: string; icon: React.ReactNode; color: string }> = {
  PASSENGER: { label: 'Passageiro', icon: <Tag size={16} />, color: 'text-blue-400' },
  MOTOTAXI: { label: 'Mototáxi', icon: <Bike size={16} />, color: 'text-orange-400' },
  DELIVERY: { label: 'Entrega', icon: <Package size={16} />, color: 'text-green-400' },
  CORPORATE: { label: 'Corporativo', icon: <Briefcase size={16} />, color: 'text-purple-400' },
  SCHEDULED: { label: 'Agendado', icon: <Calendar size={16} />, color: 'text-cyan-400' },
};

const fmt = (v: number) => `R$ ${Number(v).toFixed(2)}`;

const EMPTY: Partial<ServiceCategory> = {
  name: '', serviceType: 'PASSENGER', baseFare: 3.5, pricePerKm: 2.1, pricePerMinute: 0.4, minimumFare: 6.0, active: true, allowsScheduling: false,
};

export default function CategoriasServico() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<ServiceCategory>>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [filterType, setFilterType] = useState<ServiceType | ''>('');

  const tenantId = user?.tenantId;

  const load = async () => {
    setLoading(true);
    const cats = await serviceCategoriesService.list(tenantId).catch(() => []);
    setCategories(cats);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [tenantId]);

  const handleCreate = async () => {
    if (!form.name) return;
    setSaving(true);
    const cat = await serviceCategoriesService.create({ ...form, tenantId }).catch(() => null);
    if (cat) {
      setCategories(prev => [cat, ...prev]);
      setShowForm(false);
      setForm(EMPTY);
    }
    setSaving(false);
  };

  const handleToggle = async (id: string) => {
    const updated = await serviceCategoriesService.toggleActive(id).catch(() => null);
    if (updated) setCategories(prev => prev.map(c => c.id === id ? updated : c));
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remover esta categoria?')) return;
    await serviceCategoriesService.remove(id).catch(() => {});
    setCategories(prev => prev.filter(c => c.id !== id));
  };

  const filtered = filterType ? categories.filter(c => c.serviceType === filterType) : categories;

  return (
    <div className="p-8 text-white space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Categorias de Serviço</h1>
          <p className="text-neutral-400 text-sm mt-1">Mototáxi, entregas, agendados e mais</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium transition-all">
          <Plus size={16} /> Nova Categoria
        </button>
      </div>

      {/* Filtros por tipo */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFilterType('')}
          className={`px-3 py-1.5 text-xs rounded-full transition-all ${filterType === '' ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'}`}>
          Todos
        </button>
        {(Object.keys(TYPE_CONFIG) as ServiceType[]).map(t => (
          <button key={t} onClick={() => setFilterType(t)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full transition-all ${filterType === t ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'}`}>
            <span className={filterType === t ? 'text-white' : TYPE_CONFIG[t].color}>{TYPE_CONFIG[t].icon}</span>
            {TYPE_CONFIG[t].label}
          </button>
        ))}
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">Nova Categoria</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Nome *</label>
              <input value={form.name ?? ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" placeholder="Ex: Mototáxi Express" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Tipo de Serviço</label>
              <select value={form.serviceType} onChange={e => setForm(p => ({ ...p, serviceType: e.target.value as ServiceType }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white">
                {(Object.keys(TYPE_CONFIG) as ServiceType[]).map(t => <option key={t} value={t}>{TYPE_CONFIG[t].label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Tarifa Base (R$)</label>
              <input type="number" step="0.01" value={form.baseFare ?? 0} onChange={e => setForm(p => ({ ...p, baseFare: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Preço por Km (R$)</label>
              <input type="number" step="0.01" value={form.pricePerKm ?? 0} onChange={e => setForm(p => ({ ...p, pricePerKm: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Preço por Minuto (R$)</label>
              <input type="number" step="0.01" value={form.pricePerMinute ?? 0} onChange={e => setForm(p => ({ ...p, pricePerMinute: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Tarifa Mínima (R$)</label>
              <input type="number" step="0.01" value={form.minimumFare ?? 0} onChange={e => setForm(p => ({ ...p, minimumFare: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Peso Máx. (kg, opcional)</label>
              <input type="number" value={form.maxWeightKg ?? ''} onChange={e => setForm(p => ({ ...p, maxWeightKg: parseFloat(e.target.value) || undefined }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" placeholder="Apenas para entregas" />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={form.allowsScheduling ?? false} onChange={e => setForm(p => ({ ...p, allowsScheduling: e.target.checked }))}
                  className="w-4 h-4" />
                <span className="text-sm text-neutral-400">Permite agendamento</span>
              </label>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleCreate} disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm disabled:opacity-50 flex items-center gap-2">
              {saving && <RefreshCw size={14} className="animate-spin" />}
              {saving ? 'Criando...' : 'Criar Categoria'}
            </button>
            <button onClick={() => { setShowForm(false); setForm(EMPTY); }} className="px-4 py-2 bg-neutral-700 hover:bg-neutral-600 rounded-lg text-sm">Cancelar</button>
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="text-neutral-400 animate-pulse py-4">Carregando categorias...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-12 text-center">
          <Tag size={40} className="text-neutral-600 mx-auto mb-3" />
          <p className="text-neutral-400">Nenhuma categoria encontrada.</p>
          <button onClick={() => setShowForm(true)} className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm">Criar primeira categoria</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(c => {
            const cfg = TYPE_CONFIG[c.serviceType];
            return (
              <div key={c.id} className={`bg-neutral-900 border rounded-xl p-5 transition-all ${c.active ? 'border-neutral-800' : 'border-neutral-800 opacity-60'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={cfg.color}>{cfg.icon}</span>
                      <span className="font-semibold">{c.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${cfg.color} bg-neutral-800`}>{cfg.label}</span>
                      {c.allowsScheduling && <span className="text-xs text-cyan-400 bg-cyan-900/20 px-2 py-0.5 rounded-full">Agendável</span>}
                      {!c.active && <span className="text-xs text-neutral-500 bg-neutral-800 px-2 py-0.5 rounded-full">Inativo</span>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => void handleToggle(c.id)} title={c.active ? 'Desativar' : 'Ativar'}
                      className="p-1.5 hover:bg-neutral-700 rounded-lg transition-all">
                      {c.active ? <ToggleRight size={18} className="text-green-400" /> : <ToggleLeft size={18} className="text-neutral-500" />}
                    </button>
                    <button onClick={() => void handleDelete(c.id)} title="Remover"
                      className="p-1.5 hover:bg-red-900/30 rounded-lg transition-all">
                      <Trash2 size={16} className="text-neutral-500 hover:text-red-400" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-neutral-500">Base</span>
                    <p className="font-medium">{fmt(c.baseFare)}</p>
                  </div>
                  <div>
                    <span className="text-neutral-500">Por km</span>
                    <p className="font-medium">{fmt(c.pricePerKm)}</p>
                  </div>
                  <div>
                    <span className="text-neutral-500">Por min</span>
                    <p className="font-medium">{fmt(c.pricePerMinute)}</p>
                  </div>
                  <div>
                    <span className="text-neutral-500">Mínimo</span>
                    <p className="font-medium">{fmt(c.minimumFare)}</p>
                  </div>
                  {c.maxWeightKg && (
                    <div className="col-span-2">
                      <span className="text-neutral-500">Peso máx</span>
                      <p className="font-medium">{c.maxWeightKg} kg</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
