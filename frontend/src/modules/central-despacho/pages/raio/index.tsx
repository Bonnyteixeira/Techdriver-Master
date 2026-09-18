import React, { useEffect, useState } from "react";
import { CheckCircle2, Radius } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { configRaioService, ConfigRaio } from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, ToggleField } from "../../components/shared";

const RaioAtendimento: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfigRaio | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  useEffect(() => { configRaioService.get(rede.tenantId).then(setConfig); }, [rede.tenantId]);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      const novo = await configRaioService.update(rede.tenantId, config);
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
        <CentralDespachoPageHeader icon={<Radius size={20} />} title="Raio de Atendimento" />
        <CentralDespachoTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader icon={<Radius size={20} />} title="Raio de Atendimento" subtitle="Controle das áreas operacionais de busca por motoristas." />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Configuração de Raio" accent>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <Input label="Raio Inicial (km)" type="number" min={0} step="0.5" value={config.raioInicialKm} onChange={(e) => setConfig({ ...config, raioInicialKm: Number(e.target.value) })} />
          <Input label="Raio Máximo (km)" type="number" min={1} value={config.raioMaximoKm} onChange={(e) => setConfig({ ...config, raioMaximoKm: Number(e.target.value) })} />
          <Input label="Incremento (km)" type="number" min={0.5} step="0.5" value={config.incrementoKm} onChange={(e) => setConfig({ ...config, incrementoKm: Number(e.target.value) })} />
          <Input label="Tempo Entre Expansões (s)" type="number" min={1} value={config.tempoEntreExpansoesSeg} onChange={(e) => setConfig({ ...config, tempoEntreExpansoesSeg: Number(e.target.value) })} />
        </div>
      </SectionCard>

      <SectionCard title="Regras" description="Comportamento da busca por motoristas dentro do raio configurado." accent>
        <div className="divide-y divide-neutral-800">
          <ToggleField titulo="Expandir até encontrar motorista" descricao="A busca aumenta o raio progressivamente (por Incremento, a cada Tempo Entre Expansões) até o Raio Máximo enquanto procura um motorista. Combina com “Expansão Automática” das Configurações Gerais." ativo={config.expandirAteEncontrar} onChange={(v) => setConfig({ ...config, expandirAteEncontrar: v })} />
        </div>
        <p className="mt-3 text-xs text-neutral-500">A busca nunca ultrapassa o Raio Máximo, e motoristas offline, em corrida ou bloqueados nunca entram na fila — comportamento fixo do motor, não configurável.</p>
      </SectionCard>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configurações"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
        {erroSalvar && <span className="text-sm text-red-400">{erroSalvar}</span>}
      </div>
    </div>
  );
};

export default RaioAtendimento;
