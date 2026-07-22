import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { listarTenants, Tenant } from "../../../../services/tenants.service";
import { settingsService } from "../../../../services/settings.service";
import {
  areasRiscoService, AreaRisco, bloqueiosService, Bloqueio, fraudesService, Fraude,
  incidentesService, Incidente, ocorrenciasService, Ocorrencia, panicoService, PanicoEvento,
} from "../../../../services/seguranca-risco-mock.service";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";
import { exportarCsv, SectionCard, SegurancaPageHeader, SegurancaTopNav, StatTile } from "../../components/shared";
import RiscoMonitoramentoMap from "../../components/RiscoMonitoramentoMap";

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [incidentes, setIncidentes] = useState<Incidente[]>([]);
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [panicos, setPanicos] = useState<PanicoEvento[]>([]);
  const [areasRisco, setAreasRisco] = useState<AreaRisco[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      ocorrenciasService.list(rede.tenantId), incidentesService.list(rede.tenantId), fraudesService.list(rede.tenantId),
      bloqueiosService.list(rede.tenantId), panicoService.list(rede.tenantId), areasRiscoService.list(rede.tenantId),
      rede.isMaster ? listarTenants() : Promise.resolve([]),
    ]).then(([oc, inc, fr, bl, pa, ar, tn]) => {
      setOcorrencias(oc); setIncidentes(inc); setFraudes(fr); setBloqueios(bl); setPanicos(pa); setAreasRisco(ar); setTenants(tn);
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const graficoOcorrencias: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    ocorrencias.forEach((o) => contagem.set(o.status, (contagem.get(o.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" }));
  }, [ocorrencias]);

  const graficoIncidentes: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    incidentes.forEach((i) => contagem.set(i.classificacao, (contagem.get(i.classificacao) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#F97316" }));
  }, [incidentes]);

  const graficoFraudes: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    fraudes.forEach((f) => contagem.set(f.status, (contagem.get(f.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#EF4444" }));
  }, [fraudes]);

  const graficoBloqueios: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    bloqueios.forEach((b) => contagem.set(b.alvoTipo, (contagem.get(b.alvoTipo) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" }));
  }, [bloqueios]);

  const graficoPanico: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    panicos.forEach((p) => contagem.set(p.status, (contagem.get(p.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#EF4444" }));
  }, [panicos]);

  const tendencia: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    [...ocorrencias.map((o) => o.createdAt), ...fraudes.map((f) => f.createdAt)].forEach((iso) => {
      const chave = new Date(iso).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [ocorrencias, fraudes]);

  const rankingFranquias = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomePorTenant = new Map(tenants.map((t) => [t.id, t.name]));
    const pontos = new Map<string, number>();
    ocorrencias.forEach((o) => pontos.set(o.tenantId, (pontos.get(o.tenantId) ?? 0) + 1));
    fraudes.forEach((f) => pontos.set(f.tenantId, (pontos.get(f.tenantId) ?? 0) + 2));
    bloqueios.forEach((b) => pontos.set(b.tenantId, (pontos.get(b.tenantId) ?? 0) + 1));
    return Array.from(pontos.entries())
      .map(([tenantId, score]) => ({ tenantId, nome: nomePorTenant.get(tenantId) ?? tenantId, score }))
      .sort((a, b) => b.score - a.score);
  }, [ocorrencias, fraudes, bloqueios, tenants, rede.isMaster]);

  const rankingCidades = useMemo(() => {
    const pontos = new Map<string, number>();
    ocorrencias.forEach((o) => pontos.set(o.cidade, (pontos.get(o.cidade) ?? 0) + 1));
    return Array.from(pontos.entries()).map(([cidade, total]) => ({ cidade, total })).sort((a, b) => b.total - a.total);
  }, [ocorrencias]);

  const exportarRanking = () => {
    const header = rede.isMaster ? ["Franquia", "Pontuação de Risco"] : ["Cidade", "Ocorrências"];
    const rows = rede.isMaster ? rankingFranquias.map((r) => [r.nome, r.score]) : rankingCidades.map((r) => [r.cidade, r.total]);
    exportarCsv("relatorio-seguranca-ranking", header, rows);
  };

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Segurança",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Ocorrências: ${ocorrencias.length}`,
      `Incidentes: ${incidentes.length}`,
      `Fraudes: ${fraudes.length}`,
      `Bloqueios: ${bloqueios.length}`,
      `Botões de Pânico: ${panicos.length}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Segurança", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Relatórios"
        subtitle="Indicadores consolidados de segurança operacional da rede."
        actions={(
          <>
            <button onClick={exportarRanking} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar Ranking</button>
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatTile icon={<span />} label="Ocorrências" value={loading ? "—" : ocorrencias.length} accent="text-red-400" />
        <StatTile icon={<span />} label="Incidentes" value={loading ? "—" : incidentes.length} accent="text-orange-400" />
        <StatTile icon={<span />} label="Fraudes" value={loading ? "—" : fraudes.length} accent="text-red-400" />
        <StatTile icon={<span />} label="Bloqueios" value={loading ? "—" : bloqueios.length} accent="text-purple-400" />
        <StatTile icon={<span />} label="Botões de Pânico" value={loading ? "—" : panicos.length} accent="text-red-400" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Segurança</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Ocorrências por Status">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoOcorrencias} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Incidentes por Classificação">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoIncidentes} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Fraudes por Status">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFraudes} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Bloqueios por Tipo de Alvo">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoBloqueios} formatValue={(v) => `${v}`} />}</SectionCard>
      </div>
      <SectionCard title="Botões de Pânico por Status">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoPanico} formatValue={(v) => `${v}`} />}</SectionCard>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Executivo</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {rede.isMaster && (
          <SectionCard title="Ranking de Franquias" description="Maior pontuação de risco no período.">
            <div className="space-y-1.5">
              {rankingFranquias.slice(0, 10).map((r, idx) => (
                <div key={r.tenantId} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                  <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
                  <span className="font-semibold text-white">{r.score} pts</span>
                </div>
              ))}
              {rankingFranquias.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
            </div>
          </SectionCard>
        )}
        <SectionCard title="Ranking de Cidades" description="Cidades com mais ocorrências registradas.">
          <div className="space-y-1.5">
            {rankingCidades.slice(0, 10).map((r, idx) => (
              <div key={r.cidade} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                <span className="text-neutral-300">{idx + 1}. {r.cidade}</span>
                <span className="font-semibold text-white">{r.total} ocorrências</span>
              </div>
            ))}
            {rankingCidades.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Tendências">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={tendencia} formatValue={(v) => `${v} registros`} />}</SectionCard>

      <SectionCard title="Mapa de Risco">
        <FullscreenMapContainer>
          <RiscoMonitoramentoMap apiKey={apiKey} corridas={[]} panicos={[]} ocorrencias={[]} areasRisco={areasRisco.filter((a) => a.ativo)} camadas={{ corridas: false, panico: false, ocorrencias: false, areasRisco: true }} />
        </FullscreenMapContainer>
      </SectionCard>
    </div>
  );
};

export default RelatoriosPage;
