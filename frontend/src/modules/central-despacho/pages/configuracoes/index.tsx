import React, { useEffect, useState } from "react";
import { CheckCircle2, SlidersHorizontal } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { configuracoesGeraisService, ConfiguracoesGerais } from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, ToggleField } from "../../components/shared";

const ConfiguracoesGeraisPage: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracoesGerais | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  useEffect(() => { configuracoesGeraisService.get(rede.tenantId).then(setConfig); }, [rede.tenantId]);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      const novo = await configuracoesGeraisService.update(rede.tenantId, config);
      setConfig(novo);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    } catch (err: any) {
      setErroSalvar(err?.response?.data?.message ?? err?.message ?? "Não foi possível salvar as configurações.");
    } finally {
      setSalvando(false);
    }
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <CentralDespachoPageHeader icon={<SlidersHorizontal size={20} />} title="Configurações Gerais" />
        <CentralDespachoTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader
        icon={<SlidersHorizontal size={20} />}
        title="Configurações Gerais"
        subtitle={rede.isMaster && !rede.tenantId ? "Padrões globais da operação — aplicados quando uma franquia ou categoria não define regra própria." : "Padrões desta franquia — aplicados quando uma categoria não define regra própria."}
      />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Padrões da Operação" accent>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          <Input label="Tempo Padrão de Aceite (s)" type="number" min={1} value={config.tempoPadraoAceiteSeg} onChange={(e) => setConfig({ ...config, tempoPadraoAceiteSeg: Number(e.target.value) })} />
          <Input label="Raio Inicial Padrão (km)" type="number" min={0} step="0.5" value={config.raioInicialPadraoKm} onChange={(e) => setConfig({ ...config, raioInicialPadraoKm: Number(e.target.value) })} />
          <Input label="Raio Máximo Padrão (km)" type="number" min={1} value={config.raioMaximoPadraoKm} onChange={(e) => setConfig({ ...config, raioMaximoPadraoKm: Number(e.target.value) })} />
          <Input label="Tempo Entre Expansões (s)" type="number" min={1} value={config.tempoEntreExpansoesSeg} onChange={(e) => setConfig({ ...config, tempoEntreExpansoesSeg: Number(e.target.value) })} />
        </div>
        <div className="mt-3.5 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5">
          <ToggleField titulo="Expansão Automática" ativo={config.expansaoAutomatica} onChange={(v) => setConfig({ ...config, expansaoAutomatica: v })} />
        </div>
      </SectionCard>

      <SectionCard title="Comportamentos" accent>
        <div className="divide-y divide-neutral-800">
          <ToggleField titulo="Cancelar automaticamente corridas expiradas" ativo={config.cancelarAutomaticamenteExpiradas} onChange={(v) => setConfig({ ...config, cancelarAutomaticamenteExpiradas: v })} />
          <ToggleField titulo="Reencaminhar corridas recusadas" ativo={config.reencaminharRecusadas} onChange={(v) => setConfig({ ...config, reencaminharRecusadas: v })} />
          <ToggleField titulo="Expandir busca automaticamente" ativo={config.expandirBuscaAutomaticamente} onChange={(v) => setConfig({ ...config, expandirBuscaAutomaticamente: v })} />
          <ToggleField titulo="Registrar histórico de distribuição" ativo={config.registrarHistoricoDistribuicao} onChange={(v) => setConfig({ ...config, registrarHistoricoDistribuicao: v })} />
        </div>
      </SectionCard>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configurações"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
        {erroSalvar && <span className="text-sm text-red-400">{erroSalvar}</span>}
      </div>
    </div>
  );
};

export default ConfiguracoesGeraisPage;
