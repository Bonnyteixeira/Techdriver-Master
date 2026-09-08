import React from "react";
import { CheckCircle2, Cpu, Lock, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useVisibilidadeModulos } from "../../../../hooks/useVisibilidadeModulos";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { IaPageHeader, IaTopNav, SectionCard } from "../../components/shared";

// GATE IA & INSIGHTS (§16/§17) — esta tela chegou nesta auditoria com duas
// coisas erradas, as duas corrigidas aqui, nenhuma "ressalva":
//
// 1) "Integração IA" mostrava Provedor/Modelo/Status "Conectada" — tudo
//    hardcoded em localStorage (nunca refletia nada real, apesar do próprio
//    comentário do serviço dizer "somente leitura do estado real"). O motor
//    de IA & Insights não usa LLM nenhum (é regra determinística sobre dado
//    real, ver engine/rules.ts) — não existe "provedor"/"modelo"/"conexão"
//    pra mostrar, e fingir que existe é exatamente o tipo de "comportamento
//    que parece inteligente mas é baseado em dado falso" que a auditoria
//    proíbe. Removido, sem substituto — não há nada real para mostrar aqui.
//
// 2) "Módulos Monitorados" eram 10 toggles em localStorage sem nenhum efeito:
//    todo hook de engine/hooks.ts buscava os 6 domínios sempre, independente
//    do que estivesse marcado. Substituído por enforcement real: cada hook
//    (useOperacionalInsights, useFinanceiroInsights, useComercialInsights,
//    useMotoristasInsights, usePassageirosInsights, useJuridicoInsights) hoje
//    checa `Tenant.enabledModules` via `useVisibilidadeModulos` — a MESMA
//    fonte que já governa a Sidebar — antes de buscar dado. Esta tela virou
//    um espelho somente-leitura dessa fonte real (nunca um 2º lugar pra
//    configurar isso): quem decide o que uma franquia tem habilitado é a
//    Matriz, no wizard de Franquias — não um toggle escondido dentro de
//    IA & Insights.
const DOMINIOS: { moduleId: string; label: string; descricao: string }[] = [
  { moduleId: "corridas", label: "Corridas", descricao: "Insights Operacionais (demanda, cancelamento, tempo de aceite)" },
  { moduleId: "controladoria", label: "Controladoria", descricao: "Insights Financeiros (DRE oficial, fluxo de caixa)" },
  { moduleId: "financeiro", label: "Financeiro", descricao: "Insights Comerciais (receita por franquia)" },
  { moduleId: "motoristas", label: "Motoristas", descricao: "Insights de Motoristas (frota, documentação, avaliações)" },
  { moduleId: "passageiros", label: "Passageiros", descricao: "Insights de Passageiros (retenção, recorrência)" },
  { moduleId: "juridico-contratos", label: "Jurídico & Contratos", descricao: "Insights Jurídicos (contratos, licenças, autorizações)" },
];

const Configuracoes: React.FC = () => {
  const navigate = useNavigate();
  const podeVer = useVisibilidadeModulos();
  const rede = useRedeVisao();

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Configurações" subtitle="Quais domínios alimentam o motor de análise — não é aqui que se habilita, só onde se confirma." />
      <IaTopNav />

      <SectionCard
        title="Sobre o motor de IA & Insights"
        description="Regras determinísticas sobre dado real da plataforma — sem chat, sem LLM, sem provedor externo."
      >
        <div className="flex items-start gap-3 rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 text-sm text-neutral-300">
          <Cpu size={18} className="mt-0.5 shrink-0 text-[#3C82FF]" />
          <p>
            Este módulo cruza dados já existentes na plataforma (Corridas, Motoristas, Passageiros, Controladoria, Jurídico) e aplica
            limites e comparações fixas — nunca uma resposta livre. Não há integração com OpenAI/Anthropic/Gemini aqui: essa configuração
            fica em <button onClick={() => navigate("/plataforma-integracoes")} className="font-semibold text-[#3C82FF] underline-offset-2 hover:underline">Plataforma & Integrações</button>,
            e é usada por outras partes do sistema — não por este motor de regras.
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Domínios habilitados para esta operação"
        description={rede.isMaster ? "Papéis de Matriz sempre veem todos os domínios, independente do que cada franquia habilitou." : "Refletido de Tenant.enabledModules — o mesmo que decide o que aparece na sua Sidebar."}
      >
        <div className="divide-y divide-neutral-800">
          {DOMINIOS.map((d) => {
            const habilitado = podeVer({ moduleId: d.moduleId });
            return (
              <div key={d.moduleId} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-white">{d.label}</p>
                  <p className="text-xs text-neutral-500">{d.descricao}</p>
                </div>
                {habilitado ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 size={13} /> Habilitado
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-400">
                    <Lock size={13} /> Não habilitado
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {!rede.isMaster && (
          <button
            onClick={() => navigate("/franquias")}
            className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[#3C82FF] transition hover:text-[#5A94FF]"
          >
            Solicitar habilitação de um módulo à Matriz <ArrowRight size={13} />
          </button>
        )}
      </SectionCard>
    </div>
  );
};

export default Configuracoes;
