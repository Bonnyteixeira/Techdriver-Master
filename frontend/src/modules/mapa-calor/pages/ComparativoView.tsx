import React from 'react';
import { ArrowUpDown } from 'lucide-react';
import { ComparativoFranquia } from '../../../services/mapa-calor.service';

const METRICAS: { key: keyof ComparativoFranquia; label: string; fmt: (v: number) => string; melhorMaior: boolean }[] = [
  { key: 'corridas', label: 'Corridas', fmt: (v) => v.toLocaleString('pt-BR'), melhorMaior: true },
  { key: 'finalizadas', label: 'Finalizadas', fmt: (v) => v.toLocaleString('pt-BR'), melhorMaior: true },
  { key: 'canceladas', label: 'Cancelamentos', fmt: (v) => v.toLocaleString('pt-BR'), melhorMaior: false },
  { key: 'taxaCancelamento', label: 'Taxa Cancel. (%)', fmt: (v) => `${v.toFixed(1)}%`, melhorMaior: false },
  { key: 'receita', label: 'Receita (R$)', fmt: (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 }), melhorMaior: true },
  { key: 'motoristas', label: 'Motoristas', fmt: (v) => v.toLocaleString('pt-BR'), melhorMaior: true },
  { key: 'passageiros', label: 'Passageiros', fmt: (v) => v.toLocaleString('pt-BR'), melhorMaior: true },
];

const ComparativoView: React.FC<{ franquias: ComparativoFranquia[] }> = ({ franquias }) => {
  if (franquias.length < 2) {
    return <p className="text-sm text-neutral-500">Selecione de 2 a 6 franquias para comparar.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-neutral-800 text-left">
            <th className="py-2 pr-4 text-xs uppercase tracking-wide text-neutral-500">
              <span className="inline-flex items-center gap-1"><ArrowUpDown size={12} /> Métrica</span>
            </th>
            {franquias.map((f) => (
              <th key={f.tenantId} className="py-2 px-3 text-right text-neutral-200">{f.nome}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {METRICAS.map((m) => {
            const valores = franquias.map((f) => Number(f[m.key]));
            const melhor = m.melhorMaior ? Math.max(...valores) : Math.min(...valores);
            return (
              <tr key={m.key} className="border-b border-neutral-900">
                <td className="py-2 pr-4 text-neutral-400">{m.label}</td>
                {franquias.map((f, i) => {
                  const isMelhor = valores[i] === melhor && valores.some((v) => v !== melhor);
                  return (
                    <td
                      key={f.tenantId}
                      className={`py-2 px-3 text-right font-semibold ${isMelhor ? 'text-emerald-400' : 'text-neutral-200'}`}
                    >
                      {m.fmt(valores[i])}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          <tr>
            <td className="py-2 pr-4 text-neutral-400">Dia mais movimentado</td>
            {franquias.map((f) => (
              <td key={f.tenantId} className="py-2 px-3 text-right text-neutral-300">{f.diaMaisMovimentado ?? '—'}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-3 text-[11px] text-neutral-600">Verde = melhor valor da linha entre as franquias comparadas.</p>
    </div>
  );
};

export default ComparativoView;
