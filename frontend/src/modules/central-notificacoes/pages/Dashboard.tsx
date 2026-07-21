import React, { useEffect, useMemo, useState } from "react";
import { Send, CalendarClock, Percent, MailOpen, Radio, AlertTriangle, Clock3, Trophy } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtDateTime, fmtNum } from "../../../lib/utils";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, StatTile, StatusNotificacaoBadge } from "../components/shared";
import { notificacoesService, Notificacao } from "../../../services/central-notificacoes-mock.service";
import MiniBarChart from "../../financeiro/components/MiniBarChart";

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const CentralNotificacoesDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [notifs, setNotifs] = useState<Notificacao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    notificacoesService.list(rede.tenantId).then(setNotifs).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const concluidas = useMemo(() => notifs.filter((n) => n.status === "CONCLUIDA"), [notifs]);
  const agendadas = useMemo(() => notifs.filter((n) => n.status === "AGENDADA"), [notifs]);

  const enviadasHoje = concluidas.filter((n) => n.enviadoEm && isHoje(n.enviadoEm)).length;
  const totalDestinatarios = concluidas.reduce((s, n) => s + n.destinatariosCount, 0);
  const totalEntregues = concluidas.reduce((s, n) => s + n.entreguesCount, 0);
  const totalAbertos = concluidas.reduce((s, n) => s + n.abertosCount, 0);
  const totalFalhas = concluidas.reduce((s, n) => s + n.falhasCount, 0);
  const taxaEntrega = totalDestinatarios > 0 ? (totalEntregues / totalDestinatarios) * 100 : 0;
  const taxaAbertura = totalEntregues > 0 ? (totalAbertos / totalEntregues) * 100 : 0;

  const notificacoesPorDia = useMemo(() => {
    const mapa = new Map<string, number>();
    const hoje = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(hoje); d.setDate(hoje.getDate() - i);
      mapa.set(d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), 0);
    }
    notifs.forEach((n) => {
      const label = new Date(n.criadoEm).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      if (mapa.has(label)) mapa.set(label, (mapa.get(label) ?? 0) + 1);
    });
    return Array.from(mapa.entries()).map(([label, value]) => ({ label, value }));
  }, [notifs]);

  const topCampanhas = useMemo(
    () => [...concluidas].filter((n) => n.entreguesCount > 0).sort((a, b) => (b.abertosCount / b.entreguesCount) - (a.abertosCount / a.entreguesCount)).slice(0, 6),
    [concluidas],
  );

  const graficoTaxaAbertura = topCampanhas.map((n) => ({ label: n.titulo, value: Number(((n.abertosCount / n.entreguesCount) * 100).toFixed(1)) }));
  const graficoTaxaEntrega = topCampanhas.map((n) => ({ label: n.titulo, value: Number(((n.entreguesCount / n.destinatariosCount) * 100).toFixed(1)), color: "#10B981" }));
  const graficoEngajamento = topCampanhas.map((n) => ({ label: n.titulo, value: n.abertosCount, color: "#A855F7" }));

  const proximosAgendamentos = useMemo(
    () => [...agendadas].sort((a, b) => new Date(`${a.dataAgendada}T${a.horaAgendada ?? "00:00"}`).getTime() - new Date(`${b.dataAgendada}T${b.horaAgendada ?? "00:00"}`).getTime()).slice(0, 5),
    [agendadas],
  );

  const ultimasNotificacoes = notifs.slice(0, 6);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader title="Central de Notificações" subtitle="Canal oficial de comunicação Push com motoristas e passageiros." />
      <CentralNotifTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Send size={18} />} label="Enviadas Hoje" value={loading ? "—" : fmtNum(enviadasHoje)} accent="text-emerald-400" />
        <StatTile icon={<CalendarClock size={18} />} label="Agendadas" value={loading ? "—" : fmtNum(agendadas.length)} accent="text-sky-400" />
        <StatTile icon={<Percent size={18} />} label="Taxa de Entrega" value={loading ? "—" : `${taxaEntrega.toFixed(1)}%`} accent="text-[#3C82FF]" />
        <StatTile icon={<MailOpen size={18} />} label="Taxa de Abertura" value={loading ? "—" : `${taxaAbertura.toFixed(1)}%`} accent="text-amber-400" />
        <StatTile icon={<Radio size={18} />} label="Campanhas Ativas" value={loading ? "—" : fmtNum(agendadas.length)} accent="text-purple-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Falhas de Entrega" value={loading ? "—" : fmtNum(totalFalhas)} accent="text-red-400" />
      </div>

      <SectionCard title="Notificações por Dia" description="Últimos 7 dias (criadas ou agendadas).">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={notificacoesPorDia} formatValue={(v) => fmtNum(v)} />}
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Taxa de Entrega por Campanha">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : graficoTaxaEntrega.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma campanha concluída ainda.</p> : <MiniBarChart data={graficoTaxaEntrega} formatValue={(v) => `${v}%`} />}
        </SectionCard>
        <SectionCard title="Taxa de Abertura por Campanha">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : graficoTaxaAbertura.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma campanha concluída ainda.</p> : <MiniBarChart data={graficoTaxaAbertura} formatValue={(v) => `${v}%`} />}
        </SectionCard>
      </div>

      <SectionCard title="Engajamento por Campanha" description="Total de aberturas por campanha.">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : graficoEngajamento.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma campanha concluída ainda.</p> : <MiniBarChart data={graficoEngajamento} formatValue={(v) => fmtNum(v)} />}
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Últimas Notificações">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : ultimasNotificacoes.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma notificação ainda.</p> : (
            <ul className="space-y-2 text-sm">
              {ultimasNotificacoes.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                  <span className="truncate font-medium text-white">{n.titulo}</span>
                  <StatusNotificacaoBadge status={n.status} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Próximos Agendamentos">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : proximosAgendamentos.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhum agendamento futuro.</p> : (
            <ul className="space-y-2 text-sm">
              {proximosAgendamentos.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                  <span className="truncate font-medium text-white">{n.titulo}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-neutral-400"><Clock3 size={12} /> {n.dataAgendada} {n.horaAgendada}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Maior Engajamento">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : topCampanhas.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma campanha concluída ainda.</p> : (
            <ul className="space-y-2 text-sm">
              {topCampanhas.slice(0, 5).map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                  <span className="truncate font-medium text-white">{n.titulo}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-400"><Trophy size={12} /> {((n.abertosCount / n.entreguesCount) * 100).toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <p className="text-xs text-neutral-600">Última atualização: {fmtDateTime(new Date())}</p>
    </div>
  );
};

export default CentralNotificacoesDashboard;
