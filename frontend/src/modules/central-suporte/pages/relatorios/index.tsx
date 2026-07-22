import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { listarTenants, Tenant } from "../../../../services/tenants.service";
import { supportService, SupportTicket } from "../../../../services/support.service";
import { CATEGORIAS_TICKET, slaConfigService, SlaConfig } from "../../../../services/central-suporte-mock.service";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { exportarCsv, SectionCard, SuportePageHeader, SuporteTopNav, StatTile } from "../../components/shared";

function horasEntre(a: string, b: string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
}

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [slaConfigs, setSlaConfigs] = useState<SlaConfig[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      supportService.list({ tenantId: rede.tenantId }),
      rede.isMaster ? listarTenants() : Promise.resolve([]),
      slaConfigService.list(rede.tenantId ?? "toda-rede"),
    ]).then(([tk, tn, sla]) => { setTickets(tk); setTenants(tn); setSlaConfigs(sla); }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  const chamados = useMemo(() => tickets.filter((t) => t.tipo === "CHAMADO"), [tickets]);
  const incidentes = useMemo(() => tickets.filter((t) => t.tipo === "INCIDENTE"), [tickets]);
  const resolvidos = useMemo(() => tickets.filter((t) => t.resolvedAt), [tickets]);

  const tempoMedioResolucao = resolvidos.length > 0 ? resolvidos.reduce((acc, t) => acc + horasEntre(t.createdAt, t.resolvedAt!), 0) / resolvidos.length : null;

  const slaPorCategoria = useMemo(() => new Map(slaConfigs.map((s) => [s.categoria, s])), [slaConfigs]);
  const { cumprido, violado } = useMemo(() => {
    let c = 0, v = 0;
    resolvidos.forEach((t) => {
      const sla = slaPorCategoria.get(t.category);
      if (!sla) return;
      if (horasEntre(t.createdAt, t.resolvedAt!) > sla.tempoResolucaoHoras) v++; else c++;
    });
    return { cumprido: c, violado: v };
  }, [resolvidos, slaPorCategoria]);
  const percentualSlaCumprido = (cumprido + violado) > 0 ? (cumprido / (cumprido + violado)) * 100 : null;

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    tickets.forEach((t) => contagem.set(t.category, (contagem.get(t.category) ?? 0) + 1));
    return CATEGORIAS_TICKET.filter((c) => contagem.has(c.value)).map((c) => ({ label: c.label, value: contagem.get(c.value) ?? 0, color: "#0055FF" }));
  }, [tickets]);

  const rankingFranquias = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomes = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    tickets.forEach((t) => { const nome = nomes.get(t.tenantId ?? "") ?? t.tenantId ?? "—"; contagem.set(nome, (contagem.get(nome) ?? 0) + 1); });
    return Array.from(contagem.entries()).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total);
  }, [tickets, tenants, rede.isMaster]);

  const rankingProblemas = useMemo(() => {
    const contagem = new Map<string, number>();
    tickets.forEach((t) => { const chave = t.subcategoria || t.category; contagem.set(chave, (contagem.get(chave) ?? 0) + 1); });
    return Array.from(contagem.entries()).map(([problema, total]) => ({ problema, total })).sort((a, b) => b.total - a.total).slice(0, 10);
  }, [tickets]);

  const produtividadeEquipes = useMemo(() => {
    const contagem = new Map<string, number>();
    tickets.forEach((t) => { if (t.assignedTo && (t.status === "RESOLVIDO" || t.status === "FECHADO")) contagem.set(t.assignedTo, (contagem.get(t.assignedTo) ?? 0) + 1); });
    return Array.from(contagem.entries()).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total);
  }, [tickets]);

  const exportar = () => {
    const header = ["Problema", "Total"];
    const rows = rankingProblemas.map((r) => [r.problema, r.total]);
    exportarCsv("relatorio-suporte-problemas", header, rows);
  };

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Central de Suporte",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Chamados: ${chamados.length}`,
      `Incidentes: ${incidentes.length}`,
      `SLA Cumprido: ${percentualSlaCumprido != null ? `${percentualSlaCumprido.toFixed(0)}%` : "—"}`,
      `Tempo Médio de Resolução: ${tempoMedioResolucao != null ? `${tempoMedioResolucao.toFixed(1)}h` : "—"}`,
      `Total de Registros: ${tickets.length}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Central de Suporte", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Relatórios"
        subtitle="Indicadores operacionais e executivos do Service Desk."
        actions={(
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Operacionais</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<span />} label="Chamados" value={loading ? "—" : chamados.length} accent="text-[#3C82FF]" />
        <StatTile icon={<span />} label="Incidentes" value={loading ? "—" : incidentes.length} accent="text-red-400" />
        <StatTile icon={<span />} label="SLA Cumprido" value={loading ? "—" : percentualSlaCumprido != null ? `${percentualSlaCumprido.toFixed(0)}%` : "—"} accent="text-emerald-400" />
        <StatTile icon={<span />} label="Tempo Médio de Resolução" value={loading ? "—" : tempoMedioResolucao != null ? `${tempoMedioResolucao.toFixed(1)}h` : "—"} accent="text-amber-400" />
        <StatTile icon={<span />} label="Total de Registros" value={loading ? "—" : tickets.length} accent="text-neutral-300" />
      </div>

      <SectionCard title="Chamados por Categoria">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCategoria} formatValue={(v) => `${v}`} />}</SectionCard>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Executivos</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {rede.isMaster && (
          <SectionCard title="Chamados por Franquia">
            <div className="space-y-1.5">
              {rankingFranquias.slice(0, 10).map((r, idx) => (
                <div key={r.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                  <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
                  <span className="font-semibold text-white">{r.total}</span>
                </div>
              ))}
              {rankingFranquias.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
            </div>
          </SectionCard>
        )}
        <SectionCard title="Ranking de Problemas" description="Subcategorias mais frequentes.">
          <div className="space-y-1.5">
            {rankingProblemas.map((r, idx) => (
              <div key={r.problema} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                <span className="text-neutral-300">{idx + 1}. {r.problema}</span>
                <span className="font-semibold text-white">{r.total}</span>
              </div>
            ))}
            {rankingProblemas.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Produtividade das Equipes" description="Chamados resolvidos por responsável.">
        <div className="space-y-1.5">
          {produtividadeEquipes.map((r, idx) => (
            <div key={r.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
              <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
              <span className="font-semibold text-white">{r.total} resolvido(s)</span>
            </div>
          ))}
          {produtividadeEquipes.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
        </div>
      </SectionCard>
    </div>
  );
};

export default RelatoriosPage;
