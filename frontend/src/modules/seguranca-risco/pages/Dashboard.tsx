import React, { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon, ShieldAlert, FileWarning, CheckCircle2, Fingerprint, UserX, UserRoundX, CarFront,
  Siren, MapPinned, Radar, Sparkles,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { listarTenants, Tenant } from "../../../services/tenants.service";
import { settingsService } from "../../../services/settings.service";
import {
  areasRiscoService, AreaRisco, bloqueiosService, Bloqueio, fraudesService, Fraude,
  incidentesService, Incidente, ocorrenciasService, Ocorrencia, panicoService, PanicoEvento,
} from "../../../services/seguranca-risco-mock.service";
import { analisarSeguranca } from "../engine/rules";
import { InsightSeguranca } from "../engine/types";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";
import { FullscreenMapContainer } from "../../../components/FullscreenMapContainer";
import { SectionCard, SegurancaPageHeader, SegurancaTopNav, StatTile } from "../components/shared";
import RiscoMonitoramentoMap from "../components/RiscoMonitoramentoMap";

const ATIVAS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}
function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const PRIORIDADE_COR: Record<InsightSeguranca["prioridade"], string> = {
  CRITICA: "text-red-300 bg-red-500/10 border-red-800/40",
  ALTA: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  MEDIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  BAIXA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};

const SegurancaRiscoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [incidentes, setIncidentes] = useState<Incidente[]>([]);
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [panicos, setPanicos] = useState<PanicoEvento[]>([]);
  const [areasRisco, setAreasRisco] = useState<AreaRisco[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [cidadeFiltro, setCidadeFiltro] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      ocorrenciasService.list(rede.tenantId),
      incidentesService.list(rede.tenantId),
      fraudesService.list(rede.tenantId),
      bloqueiosService.list(rede.tenantId),
      panicoService.list(rede.tenantId),
      areasRiscoService.list(rede.tenantId),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      rede.isMaster ? listarTenants() : Promise.resolve([]),
    ]).then(([oc, inc, fr, bl, pa, ar, co, tn]) => {
      setOcorrencias(oc); setIncidentes(inc); setFraudes(fr); setBloqueios(bl);
      setPanicos(pa); setAreasRisco(ar); setCorridas(co.data); setTenants(tn);
    }).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const cidades = useMemo(() => Array.from(new Set(ocorrencias.map((o) => o.cidade).filter(Boolean))).sort(), [ocorrencias]);
  const ocorrenciasFiltradas = useMemo(() => cidadeFiltro ? ocorrencias.filter((o) => o.cidade === cidadeFiltro) : ocorrencias, [ocorrencias, cidadeFiltro]);

  const ocorrenciasHoje = ocorrenciasFiltradas.filter((o) => isHoje(o.createdAt)).length;
  const ocorrenciasMes = ocorrenciasFiltradas.filter((o) => isEsteMes(o.createdAt)).length;
  const incidentesAbertos = incidentes.filter((i) => i.etapa !== "CONCLUSAO" && i.etapa !== "ARQUIVAMENTO").length;
  const incidentesResolvidos = incidentes.filter((i) => i.etapa === "CONCLUSAO" || i.etapa === "ARQUIVAMENTO").length;
  const fraudesDetectadas = fraudes.length;
  const motoristasBloqueados = bloqueios.filter((b) => b.alvoTipo === "MOTORISTA" && b.ativo).length;
  const passageirosBloqueados = bloqueios.filter((b) => b.alvoTipo === "PASSAGEIRO" && b.ativo).length;
  const veiculosBloqueados = bloqueios.filter((b) => b.alvoTipo === "VEICULO" && b.ativo).length;
  const panicosAcionados = panicos.length;
  const areasAtivas = areasRisco.filter((a) => a.ativo).length;
  const corridasMonitoradas = corridas.filter((c) => ATIVAS.includes(c.status)).length;

  const insights = useMemo(
    () => analisarSeguranca({ ocorrencias, fraudes, incidentes, panicos, bloqueios, areasRisco }),
    [ocorrencias, fraudes, incidentes, panicos, bloqueios, areasRisco]
  );

  const graficoCidade: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    ocorrencias.forEach((o) => contagem.set(o.cidade, (contagem.get(o.cidade) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [ocorrencias]);

  const graficoFranquia: BarDatum[] = useMemo(() => {
    if (!rede.isMaster) return [];
    const nomePorTenant = new Map(tenants.map((t) => [t.id, t.name]));
    const contagem = new Map<string, number>();
    ocorrencias.forEach((o) => {
      const nome = nomePorTenant.get(o.tenantId) ?? o.tenantId;
      contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [ocorrencias, tenants, rede.isMaster]);

  const graficoTipoIncidente: BarDatum[] = useMemo(() => {
    const cores: Record<string, string> = { BAIXO: "#22C55E", MEDIO: "#F59E0B", ALTO: "#F97316", CRITICO: "#EF4444" };
    const contagem = new Map<string, number>();
    incidentes.forEach((i) => contagem.set(i.classificacao, (contagem.get(i.classificacao) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: cores[label] }));
  }, [incidentes]);

  const graficoFraudes: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    fraudes.forEach((f) => contagem.set(f.tipo.replace(/_/g, " "), (contagem.get(f.tipo.replace(/_/g, " ")) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#EF4444" })).sort((a, b) => b.value - a.value);
  }, [fraudes]);

  const graficoBloqueios: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    bloqueios.forEach((b) => contagem.set(b.motivo.replace(/_/g, " "), (contagem.get(b.motivo.replace(/_/g, " ")) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#F97316" })).sort((a, b) => b.value - a.value);
  }, [bloqueios]);

  const tendenciaMensal: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    ocorrencias.forEach((o) => {
      const d = new Date(o.createdAt);
      const chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [ocorrencias]);

  const mapaPanicos = useMemo(() => panicos.filter((p) => p.status !== "ENCERRADO").map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.motoristaNome, ativo: p.status === "ATIVO" })), [panicos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Dashboard" subtitle="Painel executivo de Segurança da rede." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
          <select value={cidadeFiltro} onChange={(e) => setCidadeFiltro(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<AlertOctagon size={18} />} label="Ocorrências Hoje" value={loading ? "—" : ocorrenciasHoje} accent="text-red-400" />
        <StatTile icon={<AlertOctagon size={18} />} label="Ocorrências no Mês" value={loading ? "—" : ocorrenciasMes} accent="text-amber-400" />
        <StatTile icon={<ShieldAlert size={18} />} label="Incidentes Abertos" value={loading ? "—" : incidentesAbertos} accent="text-orange-400" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Incidentes Resolvidos" value={loading ? "—" : incidentesResolvidos} accent="text-emerald-400" />
        <StatTile icon={<FileWarning size={18} />} label="Fraudes Detectadas" value={loading ? "—" : fraudesDetectadas} accent="text-red-400" />
        <StatTile icon={<UserX size={18} />} label="Motoristas Bloqueados" value={loading ? "—" : motoristasBloqueados} accent="text-orange-400" />
        <StatTile icon={<UserRoundX size={18} />} label="Passageiros Bloqueados" value={loading ? "—" : passageirosBloqueados} accent="text-orange-400" />
        <StatTile icon={<CarFront size={18} />} label="Veículos Bloqueados" value={loading ? "—" : veiculosBloqueados} accent="text-orange-400" />
        <StatTile icon={<Siren size={18} />} label="Botões de Pânico Acionados" value={loading ? "—" : panicosAcionados} accent="text-red-400" />
        <StatTile icon={<MapPinned size={18} />} label="Áreas de Risco Ativas" value={loading ? "—" : areasAtivas} accent="text-purple-400" />
        <StatTile icon={<Radar size={18} />} label="Corridas Monitoradas" value={loading ? "—" : corridasMonitoradas} accent="text-[#3C82FF]" />
        <StatTile icon={<Fingerprint size={18} />} label="Bloqueios Ativos (Total)" value={loading ? "—" : bloqueios.filter((b) => b.ativo).length} accent="text-neutral-300" />
      </div>

      {insights.length > 0 && (
        <SectionCard title="Inteligência Operacional" description="Padrões, riscos e previsões geradas automaticamente a partir dos dados do módulo (motor analítico — sem chatbot).">
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {insights.slice(0, 9).map((ins) => (
              <div key={ins.id} className={`rounded-lg border p-3 ${PRIORIDADE_COR[ins.prioridade]}`}>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                  <Sparkles size={12} /> {ins.prioridade}
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{ins.titulo}</p>
                <p className="mt-0.5 text-xs text-neutral-300">{ins.descricao}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Ocorrências por Cidade">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCidade} formatValue={(v) => `${v} ocorrências`} />}
        </SectionCard>
        {rede.isMaster ? (
          <SectionCard title="Ocorrências por Franquia">
            {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFranquia} formatValue={(v) => `${v} ocorrências`} />}
          </SectionCard>
        ) : (
          <SectionCard title="Tipos de Incidentes">
            {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoTipoIncidente} formatValue={(v) => `${v} incidentes`} />}
          </SectionCard>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {rede.isMaster && (
          <SectionCard title="Tipos de Incidentes">
            {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoTipoIncidente} formatValue={(v) => `${v} incidentes`} />}
          </SectionCard>
        )}
        <SectionCard title="Fraudes Detectadas por Tipo">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFraudes} formatValue={(v) => `${v} fraudes`} />}
        </SectionCard>
        <SectionCard title="Bloqueios por Motivo">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoBloqueios} formatValue={(v) => `${v} bloqueios`} />}
        </SectionCard>
      </div>

      <SectionCard title="Tendência Mensal de Ocorrências">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={tendenciaMensal} formatValue={(v) => `${v} ocorrências`} />}
      </SectionCard>

      <SectionCard title="Mapa de Risco" description="Áreas de risco ativas e botões de pânico não encerrados.">
        <FullscreenMapContainer>
          <RiscoMonitoramentoMap
            apiKey={apiKey}
            corridas={[]}
            panicos={mapaPanicos}
            ocorrencias={[]}
            areasRisco={areasRisco.filter((a) => a.ativo)}
            camadas={{ corridas: false, panico: true, ocorrencias: false, areasRisco: true }}
          />
        </FullscreenMapContainer>
      </SectionCard>
    </div>
  );
};

export default SegurancaRiscoDashboard;
