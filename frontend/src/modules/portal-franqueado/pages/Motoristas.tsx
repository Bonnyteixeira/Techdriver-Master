import React, { useState } from 'react';
import { useFranchiseeDrivers } from '../../../hooks/useFranchisee';

const STATUS_COLORS: Record<string, string> = {
  ATIVO: 'text-green-400', INATIVO: 'text-neutral-400', SUSPENSO: 'text-yellow-400',
  PENDENTE: 'text-blue-400', BLOQUEADO: 'text-red-400',
};

interface MotoristasProps { tenantId: string }

const Motoristas: React.FC<MotoristasProps> = ({ tenantId }) => {
  const [page, setPage] = useState(1);
  const { data, meta, loading } = useFranchiseeDrivers(tenantId, page);

  return (
    <div className="p-8 text-white">
      <h1 className="text-3xl font-bold mb-6">Motoristas</h1>

      {loading ? (
        <div className="text-neutral-400">Carregando...</div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-neutral-700 text-neutral-400 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Nome</th>
                <th className="text-left px-4 py-3">Email</th>
                <th className="text-left px-4 py-3">Cidade</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Corridas</th>
                <th className="text-right px-4 py-3">Avaliação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {data.map((d: any) => (
                <tr key={d.id} className="hover:bg-neutral-800 transition-colors">
                  <td className="px-4 py-3 font-medium">{d.name}</td>
                  <td className="px-4 py-3 text-neutral-400 text-xs">{d.email}</td>
                  <td className="px-4 py-3 text-neutral-400">{d.city ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={STATUS_COLORS[d.status] ?? 'text-neutral-300'}>{d.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right">{d.totalRides ?? 0}</td>
                  <td className="px-4 py-3 text-right text-amber-400">{d.rating ?? '—'} ★</td>
                </tr>
              ))}
              {!data.length && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Nenhum motorista encontrado</td></tr>
              )}
            </tbody>
          </table>
          {meta.totalPages > 1 && (
            <div className="flex justify-between items-center px-4 py-3 border-t border-neutral-700 text-xs text-neutral-400">
              <span>{meta.total} motoristas no total</span>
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

export default Motoristas;
