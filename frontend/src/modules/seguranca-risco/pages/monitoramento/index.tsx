import React, { useEffect, useMemo, useState } from "react";
import { Ban, Radar, ShieldAlert, Siren } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { settingsService } from "../../../../services/settings.service";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import {
  areasRiscoService, AreaRisco, bloqueiosService, Bloqueio, incidentesService, Incidente,
  ocorrenciasService, Ocorrencia, panicoService, PanicoEvento,
} from "../../../../services/seguranca-risco-mock.service";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";
import { SectionCard, SegurancaPageHeader, SegurancaTopNav, StatTile } from "../../components/shared";
import RiscoMonitoramentoMap from "../../components/RiscoMonitoramentoMap";

const ATIVAS: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const MonitoramentoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [panicos, setPanicos] = useState<PanicoEvento[]>([]);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [incidentes, setIncidentes] = useState<Incidente[]>([]);
  const [areasRisco, setAreasRisco] = useState<AreaRisco[]>([]);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [loading, setLoading] = useState(true);

  const [camadas, setCamadas] = useState({ corridas: true, panico: true, ocorrencias: true, areasRisco: true });

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      panicoService.list(rede.tenantId),
      ocorrenciasService.list(rede.tenantId),
      incidentesService.list(rede.tenantId),
      areasRiscoService.list(rede.tenantId),
      bloqueiosService.list(rede.tenantId),
    ]).then(([co, pa, oc, inc, ar, bl]) => {
      setCorridas(co.data); setPanicos(pa); setOcorrencias(oc); setIncidentes(inc); setAreasRisco(ar); setBloqueios(bl);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const corridasAtivas = useMemo(() => corridas.filter((c) => ATIVAS.includes(c.status) && c.origemLat != null && c.origemLng != null), [corridas]);
  const panicosAbertos = useMemo(() => panicos.filter((p) => p.status !== "ENCERRADO"), [panicos]);
  const ocorrenciasComGeo = useMemo(() => ocorrencias.filter((o) => o.lat != null && o.lng != null), [ocorrencias]);
  const incidentesAbertos = incidentes.filter((i) => i.etapa !== "CONCLUSAO" && i.etapa !== "ARQUIVAMENTO").length;
  const bloqueiosAtivos = bloqueios.filter((b) => b.ativo).length;

  const mapCorridas = corridasAtivas.map((c) => ({ id: c.id, lat: c.origemLat as number, lng: c.origemLng as number, label: `${c.origemEndereco} → ${c.destinoEndereco}` }));
  const mapPanicos = panicosAbertos.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.motoristaNome, ativo: p.status === "ATIVO" }));
  const mapOcorrencias = ocorrenciasComGeo.map((o) => ({ id: o.id, lat: o.lat as number, lng: o.lng as number, label: o.resumo }));

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Monitoramento em Tempo Real" subtitle="Mapa único com corridas ativas, pânico, ocorrências e áreas de risco da rede." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Radar size={18} />} label="Corridas Ativas" value={loading ? "—" : corridasAtivas.length} accent="text-[#0055FF]" />
        <StatTile icon={<Siren size={18} />} label="Pânico em Aberto" value={loading ? "—" : panicosAbertos.length} accent="text-red-400" />
        <StatTile icon={<ShieldAlert size={18} />} label="Incidentes Abertos" value={loading ? "—" : incidentesAbertos} accent="text-orange-400" />
        <StatTile icon={<Ban size={18} />} label="Bloqueios Ativos" value={loading ? "—" : bloqueiosAtivos} accent="text-neutral-300" />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        {([
          { key: "corridas", label: "Corridas Ativas" },
          { key: "panico", label: "Botões de Pânico" },
          { key: "ocorrencias", label: "Ocorrências" },
          { key: "areasRisco", label: "Áreas de Risco" },
        ] as const).map((c) => (
          <button
            key={c.key}
            onClick={() => setCamadas((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${camadas[c.key] ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300"}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <SectionCard title="Mapa Operacional" className="p-0" description={undefined}>
        <FullscreenMapContainer className="relative h-[75vh] min-h-[500px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <RiscoMonitoramentoMap apiKey={apiKey} corridas={mapCorridas} panicos={mapPanicos} ocorrencias={mapOcorrencias} areasRisco={areasRisco.filter((a) => a.ativo)} camadas={camadas} />
        </FullscreenMapContainer>
      </SectionCard>
    </div>
  );
};

export default MonitoramentoPage;
