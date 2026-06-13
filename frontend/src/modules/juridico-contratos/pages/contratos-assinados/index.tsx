import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Plus, FileText, CheckCircle, Clock, XCircle, RefreshCw } from "lucide-react";
import { contractsService, Contract, ContractType, ContractStatus } from "../../../../services/contracts.service";

const STATUS_CONFIG: Record<ContractStatus, { label: string; color: string }> = {
  RASCUNHO: { label: 'Rascunho', color: 'text-neutral-400 bg-neutral-800' },
  PENDENTE_ASSINATURA: { label: 'Pend. Assinatura', color: 'text-yellow-400 bg-yellow-900/30' },
  ATIVO: { label: 'Ativo', color: 'text-green-400 bg-green-900/30' },
  VENCIDO: { label: 'Vencido', color: 'text-red-400 bg-red-900/30' },
  CANCELADO: { label: 'Cancelado', color: 'text-red-500 bg-red-900/20' },
  RENOVADO: { label: 'Renovado', color: 'text-blue-400 bg-blue-900/30' },
};

const TYPE_LABELS: Record<ContractType, string> = {
  FRANQUIA: 'Franquia',
  WHITE_LABEL: 'White Label',
  PARCERIA: 'Parceria',
};

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('pt-BR') : '—';

const ContratosAssinados: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ContractStatus | ''>('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<Contract>>({ contractType: 'FRANQUIA', monthlyValue: 0, royaltyPercent: 0 });
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    contractsService.list(filter ? { status: filter } : undefined)
      .then(setContracts)
      .catch(() => setContracts([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [filter]);

  const handleCreate = async () => {
    if (!form.partyName || !form.title) return;
    setSaving(true);
    try {
      const created = await contractsService.create(form);
      setContracts(prev => [created, ...prev]);
      setShowForm(false);
      setForm({ contractType: 'FRANQUIA', monthlyValue: 0, royaltyPercent: 0 });
    } catch {}
    setSaving(false);
  };

  const handleSign = async (id: string) => {
    try {
      const updated = await contractsService.sign(id);
      setContracts(prev => prev.map(c => c.id === id ? updated : c));
    } catch {}
  };

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + "/");
  const buttons = [
    { label: "Modelos de Contrato", path: "/juridico-contratos/modelos-contrato" },
    { label: "Contratos Assinados", path: "/juridico-contratos/contratos-assinados" },
    { label: "Aditivos", path: "/juridico-contratos/aditivos" },
    { label: "Jurídico", path: "/juridico-contratos/juridico" },
    { label: "INPI", path: "/juridico-contratos/inpi" },
    { label: "Compliance", path: "/juridico-contratos/compliance" },
    { label: "Documentos Oficiais", path: "/juridico-contratos/documentos-oficiais" },
  ];

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all">
        <ArrowLeft size={22} /><span className="text-sm font-medium">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Contratos</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium transition-all">
          <Plus size={16} /> Novo Contrato
        </button>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        {buttons.map((btn, i) => (
          <button key={i} onClick={() => navigate(btn.path)}
            className={`px-5 py-2 rounded-lg font-semibold text-sm transition-all border ${isActive(btn.path) ? 'bg-blue-600 text-white border-blue-500' : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:bg-blue-700 hover:text-white'}`}>
            {btn.label}
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {(['', 'RASCUNHO', 'PENDENTE_ASSINATURA', 'ATIVO', 'VENCIDO'] as const).map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-xs rounded-full transition-all ${filter === s ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'}`}>
            {s === '' ? 'Todos' : STATUS_CONFIG[s]?.label ?? s}
          </button>
        ))}
      </div>

      {showForm && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 mb-6 space-y-4">
          <h2 className="text-lg font-semibold">Novo Contrato</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Tipo</label>
              <select value={form.contractType} onChange={e => setForm(p => ({ ...p, contractType: e.target.value as ContractType }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white">
                {(['FRANQUIA', 'WHITE_LABEL', 'PARCERIA'] as ContractType[]).map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Nome da Parte *</label>
              <input value={form.partyName ?? ''} onChange={e => setForm(p => ({ ...p, partyName: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" placeholder="Razão social ou nome" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-neutral-400 mb-1">Título do Contrato *</label>
              <input value={form.title ?? ''} onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" placeholder="Ex: Contrato de Franquia - Cidade X" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Valor Mensal (R$)</label>
              <input type="number" value={form.monthlyValue ?? 0} onChange={e => setForm(p => ({ ...p, monthlyValue: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Royalty (%)</label>
              <input type="number" value={form.royaltyPercent ?? 0} onChange={e => setForm(p => ({ ...p, royaltyPercent: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Início de Vigência</label>
              <input type="date" value={form.startsAt ?? ''} onChange={e => setForm(p => ({ ...p, startsAt: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">Vencimento</label>
              <input type="date" value={form.expiresAt ?? ''} onChange={e => setForm(p => ({ ...p, expiresAt: e.target.value }))}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-white" />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleCreate} disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm disabled:opacity-50 flex items-center gap-2">
              {saving && <RefreshCw size={14} className="animate-spin" />}
              {saving ? 'Salvando...' : 'Criar Contrato'}
            </button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 bg-neutral-700 hover:bg-neutral-600 rounded-lg text-sm">Cancelar</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-neutral-400 animate-pulse py-8">Carregando contratos...</div>
      ) : contracts.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-12 text-center">
          <FileText size={40} className="text-neutral-600 mx-auto mb-3" />
          <p className="text-neutral-400">Nenhum contrato encontrado.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {contracts.map(c => (
            <div key={c.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap mb-1">
                  <span className="font-semibold truncate">{c.title}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_CONFIG[c.status]?.color}`}>{STATUS_CONFIG[c.status]?.label}</span>
                  <span className="text-xs text-neutral-500 bg-neutral-800 px-2 py-0.5 rounded-full">{TYPE_LABELS[c.contractType]}</span>
                </div>
                <p className="text-sm text-neutral-400">{c.partyName}</p>
                <div className="flex gap-4 mt-2 text-xs text-neutral-500">
                  <span>Início: {fmtDate(c.startsAt)}</span>
                  <span>Venc: {fmtDate(c.expiresAt)}</span>
                  <span>{fmt(c.monthlyValue)}/mês · {c.royaltyPercent}% royalty</span>
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                {c.status === 'PENDENTE_ASSINATURA' && (
                  <button onClick={() => handleSign(c.id)} className="px-3 py-1.5 text-xs bg-green-700 hover:bg-green-600 rounded-lg flex items-center gap-1">
                    <CheckCircle size={12} /> Assinar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ContratosAssinados;
