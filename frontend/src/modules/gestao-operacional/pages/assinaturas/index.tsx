import React, { useEffect, useState } from "react";
import { RefreshCw, XCircle } from "lucide-react";
import { billingPlansService, SubscriptionWithDetails } from "../../../../services/billing-plans.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, AssinaturaStatusBadge, fmtBRL, fmtData } from "../../components/shared";

const AssinaturasPage: React.FC = () => {
  const rede = useRedeVisao();
  const [assinaturas, setAssinaturas] = useState<SubscriptionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);

  const carregar = () => {
    setLoading(true);
    billingPlansService.listarAssinaturas(rede.tenantId).then(setAssinaturas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const ativas = assinaturas.filter((a) => a.status === "ATIVO").length;
  const inadimplentes = assinaturas.filter((a) => a.status === "INADIMPLENTE").length;
  const receitaAtiva = assinaturas.filter((a) => a.status === "ATIVO").reduce((s, a) => s + Number(a.planoValor), 0);

  const renovar = async (id: string) => { await billingPlansService.renovarAssinatura(id); carregar(); };
  const cancelar = async (id: string) => { if (!window.confirm("Cancelar esta assinatura?")) return; await billingPlansService.cancelarAssinatura(id); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Assinaturas" subtitle="Planos de cobrança recorrente dos motoristas — renovação e cancelamento." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<RefreshCw size={16} />} label="Assinaturas Ativas" value={ativas} accent="text-emerald-400" />
        <StatTile icon={<XCircle size={16} />} label="Inadimplentes" value={inadimplentes} accent="text-red-400" />
        <StatTile icon={<RefreshCw size={16} />} label="Receita Recorrente Ativa" value={fmtBRL(receitaAtiva)} accent="text-[#0055FF]" />
      </div>

      <SectionCard title="Assinaturas">
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Motorista</th><th className="px-4 py-2.5">Plano</th><th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Início</th><th className="px-4 py-2.5">Vencimento</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : assinaturas.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Nenhuma assinatura encontrada.</td></tr>
              ) : assinaturas.map((a) => (
                <tr key={a.id} className="border-t border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{a.motoristaNome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{a.planoNome}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{fmtBRL(Number(a.planoValor))}</td>
                  <td className="px-4 py-2.5 text-neutral-500">{fmtData(a.startedAt)}</td>
                  <td className="px-4 py-2.5 text-neutral-500">{fmtData(a.expiresAt)}</td>
                  <td className="px-4 py-2.5"><AssinaturaStatusBadge status={a.status} /></td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      {(a.status === "ATIVO" || a.status === "INADIMPLENTE" || a.status === "EXPIRADO") && (
                        <button onClick={() => void renovar(a.id)} className="flex items-center gap-1 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"><RefreshCw size={12} /> Renovar</button>
                      )}
                      {a.status !== "CANCELADO" && (
                        <button onClick={() => void cancelar(a.id)} className="flex items-center gap-1 rounded-lg border border-red-800/40 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/20"><XCircle size={12} /> Cancelar</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default AssinaturasPage;
