import React, { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Info } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { configuracoesIaService, ConfiguracoesIa, ModulosMonitorados } from "../../../../services/ia-insights-mock.service";
import { IaPageHeader, IaTopNav, SectionCard, StatTile } from "../../components/shared";
import { fmtDateTime } from "../../../../lib/utils";

const Toggle: React.FC<{ ativo: boolean; onChange: (v: boolean) => void }> = ({ ativo, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!ativo)}
    className={`relative h-6 w-12 rounded-full border transition-all ${ativo ? "border-[#0047DD] bg-[#0055FF]" : "border-neutral-600 bg-neutral-700"}`}
  >
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ativo ? "left-6" : "left-0.5"}`} />
  </button>
);

const MODULOS: { key: keyof ModulosMonitorados; label: string }[] = [
  { key: "corridas", label: "Corridas" },
  { key: "motoristas", label: "Motoristas" },
  { key: "passageiros", label: "Passageiros" },
  { key: "veiculos", label: "Veículos" },
  { key: "financeiro", label: "Financeiro" },
  { key: "pagamentos", label: "Pagamentos" },
  { key: "controladoria", label: "Controladoria" },
  { key: "juridico", label: "Jurídico" },
  { key: "categorias", label: "Categorias" },
  { key: "tarifasDinamicas", label: "Tarifas Dinâmicas" },
];

const STATUS_CFG: Record<ConfiguracoesIa["status"], { label: string; cls: string }> = {
  CONECTADA: { label: "Conectada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  NAO_TESTADA: { label: "Não testada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  ERRO: { label: "Erro na conexão", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const Configuracoes: React.FC = () => {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ConfiguracoesIa | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesIaService.get().then(setConfig); }, []);

  const setModulo = (key: keyof ModulosMonitorados, value: boolean) => {
    setConfig((c) => (c ? { ...c, modulosMonitorados: { ...c.modulosMonitorados, [key]: value } } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    await configuracoesIaService.update(config);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <IaPageHeader title="Configurações" />
        <IaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  const statusCfg = STATUS_CFG[config.status];

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Configurações" subtitle="Motor de análise da IA & Insights e módulos monitorados." />
      <IaTopNav />

      <SectionCard
        title="Integração IA"
        description="Somente leitura — credenciais geridas em Franquias → Cadastro → Integrações."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon={<Cpu size={18} />} label="Provedor" value={config.provedor} accent="text-[#3C82FF]" />
          <StatTile icon={<Cpu size={18} />} label="Modelo Utilizado" value={config.modelo} accent="text-purple-400" helpKey="ia_insights.modelo_utilizado" />
          <StatTile icon={<CheckCircle2 size={18} />} label="Última Sincronização" value={config.ultimaSincronizacao ? fmtDateTime(config.ultimaSincronizacao) : "—"} accent="text-emerald-400" />
          <StatTile icon={<CheckCircle2 size={18} />} label="Última Análise" value={config.ultimaAnalise ? fmtDateTime(config.ultimaAnalise) : "—"} accent="text-amber-400" />
        </div>
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3.5">
          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusCfg.cls}`}>Status: {statusCfg.label}</span>
          <button onClick={() => navigate("/franquias")} className="flex items-center gap-1.5 text-xs font-semibold text-[#3C82FF] transition hover:text-[#5A94FF]">
            <Info size={13} /> Gerenciar credenciais em Franquias → Cadastro → Integrações
          </button>
        </div>
      </SectionCard>

      <SectionCard title="Módulos Monitorados" description="Dados considerados pelo motor de insights, alertas e oportunidades.">
        <div className="grid grid-cols-1 gap-x-6 divide-y divide-neutral-800 sm:grid-cols-2">
          {MODULOS.map((m) => (
            <div key={m.key} className="flex items-center justify-between gap-4 py-3">
              <p className="text-sm font-semibold text-white">{m.label}</p>
              <Toggle ativo={config.modulosMonitorados[m.key]} onChange={(v) => setModulo(m.key, v)} />
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar Configurações"}
        </button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default Configuracoes;
