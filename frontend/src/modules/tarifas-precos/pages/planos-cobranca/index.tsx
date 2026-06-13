import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, CheckCircle, RefreshCw, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { billingPlansService, BillingPlan, BillingType } from '../../../../services/billing-plans.service';
import { useAuth } from '../../../../contexts/AuthContext';

const TYPE_CONFIG: Record<BillingType, { label: string; desc: string }> = {
  COMMISSION: { label: 'Comissão (%)', desc: 'Percentual sobre o valor da corrida' },
  DAILY_FEE: { label: 'Taxa Diária (R$)', desc: 'Motorista paga valor fixo por dia' },
  MONTHLY_SUBSCRIPTION: { label: 'Assinatura Mensal (R$)', desc: 'Motorista paga mensalidade fixa' },
  HYBRID: { label: 'Híbrido', desc: 'Combinação de comissão + taxa' },
};

const fmt = (v: number, type: BillingType) =>
  type === 'COMMISSION' ? `${v}%` : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

export default function PlanosCobranca() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? '';

  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<BillingPlan>>({ billingType: 'COMMISSION', value: 15 });
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState<string | null>(null);

  const load = async () => {
    if (!tenantId) return;
    setLoading(true);
    const data = await billingPlansService.listAll(tenantId).catch(() => []);
    setPlans(data);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [tenantId]);

  const handleCreate = async () => {
    if (!form.name || !tenantId) return;
    setSaving(true);
    const plan = await billingPlansService.create(tenantId, form).catch(() => null);
    if (plan) {
      setPlans(prev => [plan, ...prev]);
      setShowForm(false);
      setForm({ billingType: 'COMMISSION', value: 15 });
    }
    setSaving(false);
  };

  const handleActivate = async (planId: string) => {
    setActivating(planId);
    const updated = await billingPlansService.activate(planId).catch(() => null);
    if (updated) {
      setPlans(prev => prev.map(p => ({ ...p, active: p.id === planId })));
    }
    setActivating(null);
  };

  return (
    <div className="p-6 space-y-6 text-white">
      <button onClick={() => navigate(-1)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all flex items-center gap-2">
        <ArrowLeft size={18} /> Voltar
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><CreditCard size={24} className="text-blue-400" /> Planos de Cobrança</h1>
          <p className="text-neutral-400 text-sm mt-1">Defina como os motoristas são cobrados pela plataforma</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium transition-all">
          <Plus size={16} /> Novo Plano
        </button>
      </div>

      {showForm && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">Novo Plano de Cobrança</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Nome do Plano *</label>
              <input value={form.name ?? ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" placeholder="Ex: Plano Comissão 15%" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Tipo de Cobrança</label>
              <select value={form.billingType} onChange={e => setForm(p => ({ ...p, billingType: e.target.value as BillingType }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white">
                {(Object.keys(TYPE_CONFIG) as BillingType[]).map(t => (
                  <option key={t} value={t}>{TYPE_CONFIG[t].label}</option>
                ))}
              </select>
              <p className="text-xs text-neutral-500 mt-1">{TYPE_CONFIG[form.billingType ?? 'COMMISSION']?.desc}</p>
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                Valor {form.billingType === 'COMMISSION' ? '(%)' : '(R$)'}
              </label>
              <input type="number" step="0.01" value={form.value ?? 0} onChange={e => setForm(p => ({ ...p, value: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none" />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleCreate} disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm disabled:opacity-50 flex items-center gap-2">
              {saving && <RefreshCw size={14} className="animate-spin" />}
              {saving ? 'Criando...' : 'Criar Plano'}
            </button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-neutral-700 hover:bg-neutral-600 rounded-lg text-sm">Cancelar</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-neutral-400 animate-pulse">Carregando planos...</div>
      ) : plans.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-12 text-center">
          <CreditCard size={40} className="text-neutral-600 mx-auto mb-3" />
          <p className="text-neutral-400">Nenhum plano de cobrança cadastrado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map(p => (
            <div key={p.id} className={`bg-neutral-900 border rounded-xl p-5 relative ${p.active ? 'border-blue-600' : 'border-neutral-800'}`}>
              {p.active && (
                <div className="absolute top-3 right-3 flex items-center gap-1 text-xs text-green-400 bg-green-900/30 px-2 py-0.5 rounded-full">
                  <CheckCircle size={12} /> Ativo
                </div>
              )}
              <h3 className="font-semibold mb-1">{p.name}</h3>
              <p className="text-sm text-neutral-400 mb-3">{TYPE_CONFIG[p.billingType]?.label}</p>
              <div className="text-2xl font-bold text-blue-400 mb-4">{fmt(p.value, p.billingType)}</div>
              <p className="text-xs text-neutral-500 mb-3">{TYPE_CONFIG[p.billingType]?.desc}</p>
              {!p.active && (
                <button onClick={() => void handleActivate(p.id)} disabled={activating === p.id}
                  className="w-full py-2 text-sm bg-neutral-700 hover:bg-blue-600 rounded-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                  {activating === p.id && <RefreshCw size={13} className="animate-spin" />}
                  Ativar este plano
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
