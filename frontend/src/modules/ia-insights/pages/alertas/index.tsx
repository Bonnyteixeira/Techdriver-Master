import React, { useMemo, useState } from "react";
import { AlertOctagon } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { IaPageHeader, IaTopNav, SectionCard, AlertaCard, EmptyState, ErroColetaState } from "../../components/shared";
import {
  useOperacionalInsights, useFinanceiroInsights, useComercialInsights, useMotoristasInsights,
  usePassageirosInsights, useJuridicoInsights,
} from "../../engine/hooks";
import { combinarAnalises, ordenarPorPrioridade } from "../../engine/rules";
import { Categoria, Prioridade } from "../../engine/types";

const CATEGORIAS: { value: Categoria; label: string }[] = [
  { value: "OPERACIONAL", label: "Operacional" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "JURIDICO", label: "Jurídico" },
  { value: "COMERCIAL", label: "Comercial" },
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
];

const PRIORIDADES: { value: Prioridade; label: string }[] = [
  { value: "CRITICA", label: "Crítico" },
  { value: "ALTA", label: "Alto" },
  { value: "MEDIA", label: "Médio" },
  { value: "BAIXA", label: "Informativo" },
];

const PERIODOS = [
  { value: "TODOS", label: "Todo o período" },
  { value: "HOJE", label: "Hoje" },
  { value: "7D", label: "Últimos 7 dias" },
  { value: "30D", label: "Últimos 30 dias" },
] as const;

const AlertasInteligentes: React.FC = () => {
  const rede = useRedeVisao();
  const visaoDeRede = rede.isMaster && !rede.tenantId;

  const operacional = useOperacionalInsights(rede.tenantId);
  const financeiro = useFinanceiroInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const comercial = useComercialInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const motoristas = useMotoristasInsights(rede.tenantId);
  const passageiros = usePassageirosInsights(rede.tenantId);
  const juridico = useJuridicoInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const loading = operacional.loading || financeiro.loading || comercial.loading || motoristas.loading || passageiros.loading || juridico.loading;
  const algumErro = operacional.erro || financeiro.erro || comercial.erro || motoristas.erro || passageiros.erro || juridico.erro;

  const [tipo, setTipo] = useState<string>("TODOS");
  const [prioridade, setPrioridade] = useState<string>("TODAS");
  const [franquia, setFranquia] = useState<string>("TODAS");
  const [periodo, setPeriodo] = useState<string>("TODOS");
  // Referência de "agora" da janela de período: fixada ao abrir a tela e a cada
  // troca de período (antes era lida do relógio dentro do useMemo).
  const [agora, setAgora] = useState(() => Date.now());
  const trocarPeriodo = (v: string) => { setPeriodo(v); setAgora(Date.now()); };

  const alertas = useMemo(() => {
    const combinado = combinarAnalises(operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise);
    return ordenarPorPrioridade(combinado.alertas);
  }, [operacional.analise, financeiro.analise, comercial.analise, motoristas.analise, passageiros.analise, juridico.analise]);

  const franquiasDisponiveis = useMemo(() => Array.from(new Set(alertas.map((a) => a.tenantNome).filter(Boolean))) as string[], [alertas]);

  const filtrados = useMemo(() => alertas.filter((a) => {
    if (tipo !== "TODOS" && a.categoria !== tipo) return false;
    if (prioridade !== "TODAS" && a.nivel !== prioridade) return false;
    if (franquia !== "TODAS" && a.tenantNome !== franquia) return false;
    if (periodo !== "TODOS") {
      const dias = periodo === "HOJE" ? 1 : periodo === "7D" ? 7 : 30;
      const limite = agora - dias * 24 * 60 * 60 * 1000;
      if (new Date(a.geradoEm).getTime() < limite) return false;
    }
    return true;
  }), [alertas, tipo, prioridade, franquia, periodo, agora]);

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Alertas Inteligentes" subtitle="Central de monitoramento — tudo que exige atenção imediata, em um só lugar." />
      <IaTopNav />
      <RedeVisaoBar />
      {algumErro && <ErroColetaState />}

      <SectionCard title="Filtros">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger label="Tipo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="TODOS">Todos os tipos</SelectItem>
              {CATEGORIAS.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={prioridade} onValueChange={setPrioridade}>
            <SelectTrigger label="Prioridade"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="TODAS">Todas as prioridades</SelectItem>
              {PRIORIDADES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {visaoDeRede && (
            <Select value={franquia} onValueChange={setFranquia}>
              <SelectTrigger label="Franquia"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="TODAS">Todas as franquias</SelectItem>
                {franquiasDisponiveis.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={periodo} onValueChange={trocarPeriodo}>
            <SelectTrigger label="Período"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PERIODOS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </SectionCard>

      <SectionCard title="Alertas" description={`${filtrados.length} alerta(s) encontrado(s).`}>
        {loading ? <EmptyState label="Processando..." /> : filtrados.length === 0 ? (
          <div className="flex items-center gap-2 py-8 text-sm text-neutral-500">
            <AlertOctagon size={16} /> Nenhum alerta para os filtros selecionados.
          </div>
        ) : (
          <div className="space-y-2.5">{filtrados.map((a) => <AlertaCard key={a.id} alerta={a} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default AlertasInteligentes;
