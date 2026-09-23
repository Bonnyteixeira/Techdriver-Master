import React, { useEffect, useMemo, useState } from "react";
import { Radio } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../../services/veiculos.service";
import { settingsService } from "../../../../services/settings.service";
import { CorridasPageHeader, CorridasTopNav, CorridaStatusBadge } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useCorridasRealtime } from "../../../../hooks/useCorridasRealtime";
import CorridasFrotaMap from "../../components/CorridasFrotaMap";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const ATIVOS: CorridaStatus[] = ["MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

const CorridasAoVivo: React.FC = () => {
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);

  // Monitoramento ao vivo não pode misturar corridas de franquias diferentes
  // no mesmo mapa — enquanto a Matriz não tiver uma franquia específica
  // selecionada na "Visualização da Rede", seleciona a primeira automaticamente.
  useEffect(() => {
    if (rede.isMaster && !rede.franquiaId && !rede.tenantsLoading && rede.tenants.length > 0) {
      rede.setFranquiaId(rede.tenants[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rede.isMaster, rede.franquiaId, rede.tenantsLoading, rede.tenants]);

  const aguardandoFranquia = rede.isMaster && !rede.tenantId;

  // Atualização silenciosa (sem spinner) — também é o que os eventos de WebSocket disparam.
  const atualizar = () => {
    if (aguardandoFranquia) return;
    return Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([c, m, p, v]) => {
      setCorridas(c.data.filter((x) => ATIVOS.includes(x.status)));
      setMotoristas(m.data); setPassageiros(p.data); setVeiculos(v.data);
    });
  };

  const { loading } = useCarregamento(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    return atualizar();
  }, [rede.tenantId]);

  // Item 04 — sem polling: reage a eventos reais de WebSocket (aceite,
  // chegada, início, finalização, cancelamento etc.) em vez de recarregar a
  // cada 15s independente de algo ter mudado.
  useCorridasRealtime(() => { void atualizar(); });

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Corridas em Tempo Real" subtitle="Central operacional de acompanhamento ao vivo." back />
      <CorridasTopNav />
      <RedeVisaoBar permitirTodas={false} />

      {/* MAPA */}
      <FullscreenMapContainer className="relative h-[55vh] min-h-[380px] overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_18px_44px_-26px_#3C82FF66]">
        {aguardandoFranquia ? (
          <p className="flex h-full items-center justify-center text-sm text-neutral-500">Selecione uma franquia em "Visualização da Rede" para acompanhar o mapa ao vivo.</p>
        ) : (
          <>
            <CorridasFrotaMap apiKey={apiKey} corridas={corridas} selecionadaId={selecionadaId} onSelect={(c) => setSelecionadaId(c.id)} />
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-950/90 px-3 py-1.5 text-xs text-neutral-300 backdrop-blur">
              <Radio size={12} className="text-emerald-400" /> Tempo real (WebSocket)
            </div>
          </>
        )}
      </FullscreenMapContainer>

      {/* CORRIDAS ATIVAS — abaixo do mapa */}
      <div
        className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-3"
        style={{ boxShadow: "0 16px 40px -28px #3C82FF55" }}
      >
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, #3C82FF, transparent)" }} />
        <p className="relative mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">{loading ? "Carregando..." : `${corridas.length} corridas ativas`}</p>
        {!loading && corridas.length === 0 && <p className="relative py-8 text-center text-sm text-neutral-500">Nenhuma corrida ativa no momento.</p>}
        <div className="relative grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {corridas.map((c) => {
            const motorista = c.motoristaId ? motoristaPorId.get(c.motoristaId) : null;
            const passageiro = passageiroPorId.get(c.passageiroId);
            const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
            return (
              <button
                key={c.id}
                onClick={() => setSelecionadaId(c.id)}
                className={`block rounded-lg border p-3 text-left transition ${selecionadaId === c.id ? "border-blue-500 bg-blue-500/10" : "border-neutral-800 bg-neutral-950 hover:border-neutral-700"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-neutral-500">#{c.id.slice(0, 8).toUpperCase()}</span>
                  <CorridaStatusBadge status={c.status} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">{motorista?.name ?? "Motorista"}</p>
                <p className="text-xs text-neutral-400">Passageiro: {passageiro?.name ?? "—"}</p>
                <p className="text-xs text-neutral-500">Categoria: {veiculo ? CATEGORIA_LABEL[veiculo.categoria] : "—"}</p>
                <p className="mt-1 truncate text-xs text-neutral-400" title={c.origemEndereco}>De: {c.origemEndereco}</p>
                <p className="truncate text-xs text-neutral-400" title={c.destinoEndereco}>Para: {c.destinoEndereco}</p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500">
                  <span>{c.distanciaKm != null ? `${Number(c.distanciaKm).toFixed(1)} km` : "—"}</span>
                  <span>{c.duracaoMinutos != null ? `${c.duracaoMinutos} min` : "Tempo estimado indisponível"}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CorridasAoVivo;
