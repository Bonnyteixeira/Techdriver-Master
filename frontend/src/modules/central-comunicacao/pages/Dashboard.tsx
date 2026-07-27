import React, { useEffect, useMemo, useState } from "react";
import { MessageSquare, MailWarning, Users, UsersRound, Paperclip, Megaphone, MessagesSquare, Building2 } from "lucide-react";
import { getConversations, getContacts, getMessages, Conversation, Contact, Message } from "../../../services/messaging.service";
import { comunicadosService } from "../../../services/comunicacao-mock.service";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { useMessaging } from "../../../hooks/useMessaging";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

type Periodo = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["Hoje", "7 Dias", "30 Dias", "90 Dias", "12 Meses"];

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

function mensagensPorPeriodo(mensagens: Message[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const limiteMs: Record<Periodo, number> = {
    "Hoje": 24 * 3600 * 1000, "7 Dias": 7 * 24 * 3600 * 1000, "30 Dias": 30 * 24 * 3600 * 1000,
    "90 Dias": 90 * 24 * 3600 * 1000, "12 Meses": 365 * 24 * 3600 * 1000,
  };
  const buckets = new Map<string, number>();
  mensagens.forEach((m) => {
    const d = new Date(m.createdAt);
    if (agora.getTime() - d.getTime() > limiteMs[periodo]) return;
    let chave: string;
    if (periodo === "Hoje") chave = `${d.getHours().toString().padStart(2, "0")}h`;
    else if (periodo === "7 Dias" || periodo === "30 Dias") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (periodo === "90 Dias") {
      const semanas = Math.floor((agora.getTime() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(0, 12);
}

const CentralComunicacaoDashboard: React.FC = () => {
  const { onlineUserIds } = useMessaging();
  const rede = useRedeVisao();
  const [conversas, setConversas] = useState<Conversation[]>([]);
  const [contatos, setContatos] = useState<Contact[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [mensagens, setMensagens] = useState<Message[]>([]);
  const [comunicadosPublicados, setComunicadosPublicados] = useState(0);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([getConversations(), getContacts(), listarTenants(), comunicadosService.list()])
      .then(async ([convs, cont, tens, comunicados]) => {
        setConversas(convs);
        setContatos(cont);
        setTenants(tens);
        setComunicadosPublicados(comunicados.length);

        const amostra = [...convs].sort((a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime()).slice(0, 25);
        const resultados = await Promise.all(amostra.map((c) => getMessages(c.id, 1, 100).then((r) => r.data).catch(() => [])));
        setMensagens(resultados.flat());
      })
      .finally(() => setLoading(false));
  }, []);

  const mensagensHoje = useMemo(() => mensagens.filter((m) => isHoje(m.createdAt)), [mensagens]);
  const naoLidas = useMemo(() => conversas.reduce((s, c) => s + c.unreadCount, 0), [conversas]);
  const gruposAtivos = conversas.filter((c) => c.type === "GROUP").length;
  const arquivosCompartilhados = mensagens.filter((m) => m.type === "IMAGE" || m.type === "FILE").length;
  const conversasAtivas = conversas.length;

  const franquiasConectadas = useMemo(() => {
    const tenantIdsOnline = new Set(contatos.filter((c) => onlineUserIds.has(c.id) && c.tenantId).map((c) => c.tenantId));
    return tenantIdsOnline.size;
  }, [contatos, onlineUserIds]);

  const equipeOnline = useMemo(() => {
    return contatos.filter((c) => c.tenantId === rede.tenantId && onlineUserIds.has(c.id)).length;
  }, [contatos, onlineUserIds, rede.tenantId]);

  const graficoPeriodo = useMemo(() => mensagensPorPeriodo(mensagens, periodo), [mensagens, periodo]);

  const graficoDepartamento: BarDatum[] = useMemo(() => {
    const grupos = conversas.filter((c) => c.type === "GROUP");
    const contagem = new Map<string, number>();
    grupos.forEach((g) => { contagem.set(g.name ?? "Grupo", mensagens.filter((m) => m.conversationId === g.id).length); });
    return Array.from(contagem.entries()).filter(([, v]) => v > 0).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [conversas, mensagens]);

  const graficoFranquias: BarDatum[] = useMemo(() => {
    const contatoPorId = new Map(contatos.map((c) => [c.id, c]));
    const tenantPorId = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    mensagens.forEach((m) => {
      const tenantId = contatoPorId.get(m.senderId)?.tenantId;
      if (!tenantId) return;
      const nome = tenantPorId.get(tenantId) ?? tenantId;
      contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [mensagens, contatos, tenants]);

  const graficoColaboradores: BarDatum[] = useMemo(() => {
    const contatoPorId = new Map(contatos.map((c) => [c.id, c]));
    const contagem = new Map<string, number>();
    mensagens.forEach((m) => {
      const contato = contatoPorId.get(m.senderId);
      if (!contato || contato.tenantId !== rede.tenantId) return;
      contagem.set(contato.name, (contagem.get(contato.name) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [mensagens, contatos, rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader title="Dashboard" subtitle="Visão geral da comunicação corporativa da rede TechDriver." />
      <CentralComunicacaoTopNav />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<MessageSquare size={18} />} label="Mensagens Hoje" value={loading ? "—" : mensagensHoje.length} accent="text-[#3C82FF]" />
        <StatTile icon={<MailWarning size={18} />} label="Mensagens Não Lidas" value={loading ? "—" : naoLidas} accent="text-amber-400" />
        <StatTile icon={<Users size={18} />} label="Usuários Online" value={loading ? "—" : onlineUserIds.size} accent="text-emerald-400" />
        <StatTile icon={<UsersRound size={18} />} label="Grupos Ativos" value={loading ? "—" : gruposAtivos} accent="text-purple-400" />
        <StatTile icon={<Paperclip size={18} />} label="Arquivos Compartilhados" value={loading ? "—" : arquivosCompartilhados} accent="text-sky-400" />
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
        <SectionCard title="Atividade das Franquias" description="Mensagens enviadas por colaboradores de cada franquia (amostra recente).">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquias} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>
      ) : (
        <SectionCard title="Colaboradores Mais Ativos" description="Colaboradores da sua franquia com mais mensagens enviadas (amostra recente).">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoColaboradores} formatValue={(v) => `${v} mensagens`} />}
        </SectionCard>
      )}
    </div>
  );
};

export default CentralComunicacaoDashboard;
