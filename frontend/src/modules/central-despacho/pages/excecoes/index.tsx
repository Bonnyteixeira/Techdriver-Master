import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { configExcecoesService, ConfigExcecoes } from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, ToggleField } from "../../components/shared";

const ExcecoesOperacionais: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfigExcecoes | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configExcecoesService.get(rede.tenantId).then(setConfig); }, [rede.tenantId]);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    const novo = await configExcecoesService.update(rede.tenantId, config);
    setConfig(novo);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <CentralDespachoPageHeader title="Exceções Operacionais" />
        <CentralDespachoTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader title="Exceções Operacionais" subtitle="Define quem pode ou não receber corridas." />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Elegibilidade do Motorista">
        <div className="divide-y divide-neutral-800">
          <ToggleField titulo="Motorista deve estar online" ativo={config.exigeOnline} onChange={(v) => setConfig({ ...config, exigeOnline: v })} />
          <ToggleField titulo="Motorista deve estar aprovado" ativo={config.exigeAprovado} onChange={(v) => setConfig({ ...config, exigeAprovado: v })} />
          <ToggleField titulo="Veículo aprovado" ativo={config.exigeVeiculoAprovado} onChange={(v) => setConfig({ ...config, exigeVeiculoAprovado: v })} />
          <ToggleField titulo="Documentação válida" ativo={config.exigeDocumentacaoValida} onChange={(v) => setConfig({ ...config, exigeDocumentacaoValida: v })} />
          <ToggleField titulo="CNH válida" ativo={config.exigeCnhValida} onChange={(v) => setConfig({ ...config, exigeCnhValida: v })} />
          <ToggleField titulo="Sem bloqueios administrativos" ativo={config.semBloqueiosAdministrativos} onChange={(v) => setConfig({ ...config, semBloqueiosAdministrativos: v })} />
          <ToggleField titulo="Sem suspensão operacional" ativo={config.semSuspensaoOperacional} onChange={(v) => setConfig({ ...config, semSuspensaoOperacional: v })} />
        </div>
      </SectionCard>

      <SectionCard title="Regras Adicionais">
        <div className="divide-y divide-neutral-800">
          <ToggleField titulo="Permitir múltiplas corridas simultâneas" descricao="O motorista pode receber uma nova oferta mesmo com uma corrida em andamento." ativo={config.permiteMultiplasCorridasSimultaneas} onChange={(v) => setConfig({ ...config, permiteMultiplasCorridasSimultaneas: v })} />
          <ToggleField titulo="Permitir corrida durante pausa" descricao="O motorista pode receber ofertas mesmo estando em pausa programada." ativo={config.permiteCorridaDurantePausa} onChange={(v) => setConfig({ ...config, permiteCorridaDurantePausa: v })} />
          <ToggleField titulo="Permitir corrida sem foto aprovada" descricao="Dispensa a exigência de foto de perfil aprovada para receber corridas." ativo={config.permiteCorridaSemFotoAprovada} onChange={(v) => setConfig({ ...config, permiteCorridaSemFotoAprovada: v })} />
        </div>
      </SectionCard>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configurações"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default ExcecoesOperacionais;
