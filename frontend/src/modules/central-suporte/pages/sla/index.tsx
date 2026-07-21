import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { CATEGORIAS_TICKET, SlaConfig, slaConfigService } from "../../../../services/central-suporte-mock.service";
import { SectionCard, SuportePageHeader, SuporteTopNav } from "../../components/shared";

const SlaPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [configs, setConfigs] = useState<SlaConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState<string | null>(null);

  const carregar = () => {
    if (!rede.tenantId) { setConfigs([]); setLoading(false); return; }
    setLoading(true);
    slaConfigService.list(rede.tenantId).then(setConfigs).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const atualizar = (categoria: string, campo: keyof SlaConfig, valor: number | boolean) => {
    setConfigs((prev) => prev.map((c) => c.categoria === categoria ? { ...c, [campo]: valor } : c));
  };

  const salvar = async (config: SlaConfig) => {
    await slaConfigService.update(config, user?.name ?? "Sistema");
    setSalvo(config.categoria);
    setTimeout(() => setSalvo(null), 1800);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader title="SLA" subtitle="Configuração de prazos de resposta e resolução por categoria." />
      <SuporteTopNav />
      <RedeVisaoBar />

      {!rede.tenantId ? (
        <SectionCard title="Selecione uma Franquia">
          <p className="text-sm text-neutral-400">O SLA é configurado por franquia. Selecione "Franquia" na barra acima para editar os prazos dela.</p>
        </SectionCard>
      ) : loading ? (
        <p className="p-6 text-sm text-neutral-400">Carregando configurações...</p>
      ) : (
        <SectionCard title="Prazos por Categoria" description="Exemplo: Financeiro = 24h, Operacional = 8h, Crítico = 2h.">
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-2.5">Categoria</th>
                  <th className="px-4 py-2.5">Tempo de Resposta (h)</th>
                  <th className="px-4 py-2.5">Tempo de Resolução (h)</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Ações</th>
                </tr>
              </thead>
              <tbody>
                {configs.map((c) => (
                  <tr key={c.categoria} className="border-b border-neutral-800">
                    <td className="px-4 py-2.5 align-middle font-semibold text-white">{CATEGORIAS_TICKET.find((cat) => cat.value === c.categoria)?.label}</td>
                    <td className="px-4 py-2.5 align-middle">
                      <input type="number" min={1} value={c.tempoRespostaHoras} onChange={(e) => atualizar(c.categoria, "tempoRespostaHoras", +e.target.value)} className="w-24 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500" />
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <input type="number" min={1} value={c.tempoResolucaoHoras} onChange={(e) => atualizar(c.categoria, "tempoResolucaoHoras", +e.target.value)} className="w-24 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm text-white outline-none focus:border-blue-500" />
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <select value={c.ativo ? "1" : "0"} onChange={(e) => atualizar(c.categoria, "ativo", e.target.value === "1")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500">
                        <option value="1">Ativo</option>
                        <option value="0">Inativo</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <button onClick={() => void salvar(c)} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1A6BFF]">
                        {salvo === c.categoria ? <><CheckCircle2 size={13} /> Salvo</> : "Salvar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default SlaPage;
