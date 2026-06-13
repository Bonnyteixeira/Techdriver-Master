import React, { useState } from 'react';
import { useFranchiseeFinancial } from '../../../hooks/useFranchisee';

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

interface FinanceiroProps { tenantId: string }

const Financeiro: React.FC<FinanceiroProps> = ({ tenantId }) => {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const { data, loading } = useFranchiseeFinancial(tenantId, month, year);

  const months = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

  return (
    <div className="p-8 text-white">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Financeiro</h1>
        <div className="flex gap-2">
          <select value={month} onChange={e => setMonth(+e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm">
            {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
          <select value={year} onChange={e => setYear(+e.target.value)} className="bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm">
            {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-neutral-400">Carregando...</div>
      ) : data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { label: 'Receita Bruta', value: fmt(data.receitaBruta), color: 'text-green-400' },
            { label: 'Pago a Motoristas', value: fmt(data.pagoMotoristas), color: 'text-blue-400' },
            { label: 'Comissão Plataforma', value: fmt(data.comissaoPlataforma), color: 'text-yellow-400' },
            { label: 'Royalty Estimado', value: fmt(data.royaltyEstimado), color: 'text-orange-400' },
            { label: 'Receita Líquida', value: fmt(data.receitaLiquida), color: 'text-emerald-400' },
            { label: 'Corridas Finalizadas', value: data.corridas.toLocaleString('pt-BR'), color: 'text-purple-400' },
          ].map(item => (
            <div key={item.label} className="bg-neutral-900 border border-neutral-700 rounded-xl p-5">
              <p className="text-neutral-400 text-sm mb-1">{item.label}</p>
              <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-neutral-500">Sem dados para o período selecionado.</div>
      )}
    </div>
  );
};

export default Financeiro;
