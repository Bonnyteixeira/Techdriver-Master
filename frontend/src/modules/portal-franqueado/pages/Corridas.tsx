import React, { useState } from 'react';
import { useFranchiseeRides } from '../../../hooks/useFranchisee';

const STATUS_LABELS: Record<string, string> = {
  FINALIZADA: 'Finalizada', CANCELADA: 'Cancelada', EM_ANDAMENTO: 'Em Andamento',
  SOLICITADA: 'Solicitada', MOTORISTA_ACEITO: 'Aceito', MOTORISTA_A_CAMINHO: 'A Caminho',
};
const STATUS_COLORS: Record<string, string> = {
  FINALIZADA: 'text-green-400', CANCELADA: 'text-red-400', EM_ANDAMENTO: 'text-blue-400',
};

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

interface CorridasProps { tenantId: string }

const Corridas: React.FC<CorridasProps> = ({ tenantId }) => {
  const [page, setPage] = useState(1);
  const { data, meta, loading } = useFranchiseeRides(tenantId, page);

  return (
    <div className="p-8 text-white">
      <h1 className="text-3xl font-bold mb-6">Corridas</h1>

      {loading ? (
        <div className="text-neutral-400">Carregando...</div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-700 text-neutral-400 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">ID</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Origem</th>
                <th className="text-left px-4 py-3">Destino</th>
                <th className="text-right px-4 py-3">Valor</th>
                <th className="text-left px-4 py-3">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {data.map((ride: any) => (
                <tr key={ride.id} className="hover:bg-neutral-800 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-400">{ride.id.slice(0, 8)}…</td>
                  <td className="px-4 py-3">
                    <span className={STATUS_COLORS[ride.status] ?? 'text-neutral-300'}>
                      {STATUS_LABELS[ride.status] ?? ride.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300 truncate max-w-[160px]">{ride.origemEndereco ?? '—'}</td>
                  <td className="px-4 py-3 text-neutral-300 truncate max-w-[160px]">{ride.destinoEndereco ?? '—'}</td>
                  <td className="px-4 py-3 text-right text-green-400 font-medium">{ride.valorTotal ? fmt(Number(ride.valorTotal)) : '—'}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{new Date(ride.createdAt).toLocaleString('pt-BR')}</td>
                </tr>
              ))}
              {!data.length && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Nenhuma corrida encontrada</td></tr>
              )}
            </tbody>
          </table>
          {meta.totalPages > 1 && (
            <div className="flex justify-between items-center px-4 py-3 border-t border-neutral-700 text-xs text-neutral-400">
              <span>{meta.total} corridas no total</span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1 rounded bg-neutral-800 disabled:opacity-40 hover:bg-neutral-700">Anterior</button>
                <span className="px-3 py-1">{page} / {meta.totalPages}</span>
                <button disabled={page >= meta.totalPages} onClick={() => setPage(p => p + 1)} className="px-3 py-1 rounded bg-neutral-800 disabled:opacity-40 hover:bg-neutral-700">Próximo</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Corridas;
