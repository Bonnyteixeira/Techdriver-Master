import React, { useEffect, useMemo, useState } from "react";
import { MessageSquare, MailWarning, Users, UsersRound, Paperclip, Megaphone, MessagesSquare, Building2 } from "lucide-react";
import { getConversations, getContacts, getDashboardComunicacao, DashboardComunicacao, Conversation, Contact } from "../../../services/messaging.service";
import { comunicadosService } from "../../../services/central-comunicacao.service";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { useMessaging } from "../../../hooks/useMessaging";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

// Auditoria Central de Comunicação (2026-09) — achado ALTO: este dashboard
// buscava as 25 conversas mais recentes × 100 mensagens cada e agregava NO
// NAVEGADOR — uma franquia com mais de 25 conversas ativas, ou uma única
// conversa muito movimentada, sub-contava tudo. Agora os indicadores
// derivados de mensagem (Mensagens Hoje, Arquivos, os 3 gráficos) vêm de
// GET /messaging/dashboard — agregação SQL real no servidor, escopada às
// MESMAS conversas que o usuário já enxerga (nunca uma amostra). Só
// "Usuários Online"/"Franquias Conectadas"/"Equipe Online" continuam
// client-side de propósito — são presença AO VIVO (WebSocket), não um
// agregado histórico; não faz sentido "amostrar" um sinal que já é exato.
const CentralComunicacaoDashboard: React.FC = () => {
  const { onlineUserIds } = useMessaging();
  const rede = useRedeVisao();
  const [conversas, setConversas] = useState<Conversation[]>([]);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [dash, setDash] = useState<DashboardComunicacao | null>(null);
  const [comunicadosPublicados, setComunicadosPublicados] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([getConversations(), getContacts(), listarTenants(), comunicadosService.list(), getDashboardComunicacao(periodo)])
      .then(([convs, cont, tens, comunicados, dashboard]) => {
        setConversas(convs);
        setContatos(cont);
        setTenants(tens);
        setComunicadosPublicados(comunicados.length);
        setDash(dashboard);
      })
      .finally(() => setLoading(false));
  }, [periodo]);

  const naoLidas = useMemo(() => conversas.reduce((s, c) => s + c.unreadCount, 0), [conversas]);
  const gruposAtivos = conversas.filter((c) => c.type === "GROUP").length;
  const conversasAtivas = conversas.length;

  const franquiasConectadas = useMemo(() => {
    const tenantIdsOnline = new Set(contatos.filter((c) => onlineUserIds.has(c.id) && c.tenantId).map((c) => c.tenantId));
    return tenantIdsOnline.size;
  }, [contatos, onlineUserIds]);

  const equipeOnline = useMemo(() => {
    return contatos.filter((c) => c.tenantId === rede.tenantId && onlineUserIds.has(c.id)).length;
  }, [contatos, onlineUserIds, rede.tenantId]);

  const graficoPeriodo: BarDatum[] = useMemo(() => dash?.serie.map((s) => ({ label: s.label, value: s.value })) ?? [], [dash]);

  const graficoDepartamento: BarDatum[] = useMemo(
    () => (dash?.porDepartamento ?? []).map((d) => ({ label: d.nome, value: d.total, color: "#0055FF" })),
    [dash],
  );

  const tenantPorId = useMemo(() => new Map(tenants.map((t) => [t.id, t.name])), [tenants]);

  const graficoFranquias: BarDatum[] = useMemo(
    () => (dash?.porFranquia ?? [])
      .filter((f) => f.tenantId)
      .map((f) => ({ label: tenantPorId.get(f.tenantId as string) ?? (f.tenantId as string), value: f.total, color: "#00C896" })),
    [dash, tenantPorId],
  );

  const graficoColaboradores: BarDatum[] = useMemo(
    () => (dash?.porColaborador ?? []).map((c) => ({ label: c.nome, value: c.total, color: "#00C896" })),
    [dash],
  );

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader title="Dashboard" subtitle="Visão geral da comunicação corporativa da rede TechDriver." />
      <CentralComunicacaoTopNav />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<MessageSquare size={18} />} label="Mensagens Hoje" value={loading || !dash ? "—" : dash.indicadores.mensagensHoje} accent="text-[#3C82FF]" />
        <StatTile icon={<MailWarning size={18} />} label="Mensagens Não Lidas" value={loading ? "—" : naoLidas} accent="text-amber-400" />
        <StatTile icon={<Users size={18} />} label="Usuários Online" value={loading ? "—" : onlineUserIds.size} accent="text-emerald-400" />
        <StatTile icon={<UsersRound size={18} />} label="Grupos Ativos" value={loading ? "—" : gruposAtivos} accent="text-purple-400" />
        <StatTile icon={<Paperclip size={18} />} label="Arquivos Compartilhados" value={loading || !dash ? "—" : dash.indicadores.arquivosCompartilhados} accent="text-sky-400" />
        <StatTile icon={<Megaphone size={18} />} label="Comunicados Publicados" value={loading ? "—" : comunicadosPublicados} accent="text-amber-400" />
        <StatTile icon={<MessagesSquare size={18} />} label="Conversas Ativas" value={loading ? "—" : conversasAtivas} accent="text-[#0055FF]" />
        {rede.isMaster ? (
          <StatTile icon={<Building2 size={18} />} label="Franquias Conectadas" value={loading ? "—" : franquiasConectadas} accent="text-emerald-400" />
        ) : (
          <StatTile icon={<Users size={18} />} label="Equipe Online" value={loading ? "—" : equipeOnline} accent="text-emerald-400" />
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Mensagens por Período"
          actions={
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]">
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          }
        >
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPeriodo} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>

        <SectionCard title="Mensagens por Departamento" description="Grupos corporativos com mensagens recentes.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoDepartamento} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>
      </div>

      {rede.isMaster ? (
        <SectionCard title="Atividade das Franquias" description="Mensagens enviadas por colaboradores de cada franquia, no período selecionado.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquias} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>
      ) : (
        <SectionCard title="Colaboradores Mais Ativos" description="Colaboradores da sua franquia com mais mensagens enviadas, no período selecionado.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoColaboradores} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>
      )}
    </div>
  );
};

export default CentralComunicacaoDashboard;
