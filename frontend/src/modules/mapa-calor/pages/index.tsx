import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ExternalLink, Flame, Maximize2, MapPin, Minimize2, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { ADMIN_ROLES } from '../../../hooks/useVisibilidadeModulos';
import { settingsService } from '../../../services/settings.service';
import { listarTenants, Tenant } from '../../../services/tenants.service';
import {
  CAMADAS,
  CamadaMapa,
  ComparativoData,
  FranquiaHeatStats,
  HeatmapData,
  MODOS_MATRIZ,
  ModoVisualizacao,
  mapaCalorService,
  PERIODOS,
  PeriodoFiltro,
  TIPOS_VISUALIZACAO,
  TipoVisualizacao,
} from '../../../services/mapa-calor.service';
import HeatMapView from './HeatMapView';
import DetalhesRegiao from './DetalhesRegiao';
import ComparativoView from './ComparativoView';
import { useCarregamento } from '../../../hooks/useCarregamento';

const CENTRO_BRASIL = { lat: -14.235, lng: -51.9253 };

const MapaCalor: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Papéis Matriz (ADMIN_ROLES) têm os 3 modos; qualquer outro papel (franquia,
  // motorista, passageiro) fica travado em "Franquia Específica" no próprio
  // tenant — o backend (resolveHeatmapScope) reforça isso de qualquer forma.
  const isMaster = ADMIN_ROLES.includes(user?.role ?? '');

  const [modo, setModo] = useState<ModoVisualizacao>(isMaster ? 'Rede Completa' : 'Franquia Específica');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [franquiaId, setFranquiaId] = useState<string>('');
  const [buscaFranquia, setBuscaFranquia] = useState('');
  const [comparar, setComparar] = useState<string[]>([]);
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('Últimos 7 Dias');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [tipoVisualizacao, setTipoVisualizacao] = useState<TipoVisualizacao>('Todas as Corridas');
  const [camadas, setCamadas] = useState<CamadaMapa[]>(['franquias']);
  const STATUS_OPERACIONAL_TODOS = ['DISPONIVEL', 'EM_CORRIDA', 'EM_DESLOCAMENTO', 'OFFLINE'];
  const [statusMotoristaVisiveis, setStatusMotoristaVisiveis] = useState<Set<string>>(new Set(STATUS_OPERACIONAL_TODOS));
  const [franquiaSelecionada, setFranquiaSelecionada] = useState<FranquiaHeatStats | null>(null);
  const [mapaExpandido, setMapaExpandido] = useState(false);

  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [dados, setDados] = useState<HeatmapData | null>(null);
  const [comparativo, setComparativo] = useState<ComparativoData | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    if (!mapaExpandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapaExpandido(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapaExpandido]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  useEffect(() => {
    if (!isMaster) return;
    listarTenants().then(setTenants).catch(() => setTenants([]));
  }, [isMaster]);

  const tenantIdEscopo = !isMaster
    ? (user?.tenantId ?? undefined)
    : modo === 'Franquia Específica'
      ? (franquiaId || undefined)
      : undefined;

  // MODO 1 / 2 — mapa
  const { loading: loadingMapa } = useCarregamento(() => {
    if (modo === 'Comparativo') return;
    setErro(false);
    return mapaCalorService
      .getHeatmapData({
        tenantId: tenantIdEscopo,
        periodo,
        dataInicial: periodo === 'Personalizado' ? dataInicial : undefined,
        dataFinal: periodo === 'Personalizado' ? dataFinal : undefined,
        tipoVisualizacao,
        camadas,
      })
      .then(setDados)
      .catch(() => setErro(true));
  }, [modo, tenantIdEscopo, periodo, dataInicial, dataFinal, tipoVisualizacao, camadas]);

  // MODO 3 — comparativo
  const { loading: loadingComparativo } = useCarregamento(() => {
    if (modo !== 'Comparativo' || comparar.length < 2) return;
    setErro(false);
    return mapaCalorService
      .getComparativo({
        tenantIds: comparar,
        periodo,
        dataInicial: periodo === 'Personalizado' ? dataInicial : undefined,
        dataFinal: periodo === 'Personalizado' ? dataFinal : undefined,
      })
      .then(setComparativo)
      .catch(() => setErro(true));
  }, [modo, comparar, periodo, dataInicial, dataFinal]);

  // Cada modo tem seu próprio carregamento; comparativo com < 2 franquias não busca nada.
  const loading = modo === 'Comparativo' ? comparar.length >= 2 && loadingComparativo : loadingMapa;

  const tenantsFiltrados = useMemo(
    () => tenants.filter((t) => t.name.toLowerCase().includes(buscaFranquia.toLowerCase())),
    [tenants, buscaFranquia]
  );

  const franquias = useMemo(() => dados?.franquias ?? [], [dados]);
  const heatPoints = useMemo(() => dados?.points ?? [], [dados]);
  const meta = dados?.meta;

  const resumo = useMemo(() => {
    const t = dados?.totais;
    const ranked = [...franquias].sort((a, b) => b.corridas - a.corridas);
    return {
      totalCorridas: t?.corridas ?? 0,
      totalPassageiros: t?.passageirosEnvolvidos ?? 0,
      totalMotoristas: t?.motoristasEnvolvidos ?? 0,
      maisMovimentada: ranked[0],
      menosMovimentada: ranked[ranked.length - 1],
    };
  }, [dados, franquias]);

  const top5 = useMemo(() => [...franquias].sort((a, b) => b.corridas - a.corridas).slice(0, 5), [franquias]);

  const centro = useMemo(() => {
    if (franquias.length === 0) return CENTRO_BRASIL;
    if (franquias.length === 1) return franquias[0].centro;
    const lat = franquias.reduce((s, f) => s + f.centro.lat, 0) / franquias.length;
    const lng = franquias.reduce((s, f) => s + f.centro.lng, 0) / franquias.length;
    return { lat, lng };
  }, [franquias]);

  const zoom = franquias.length === 1 ? 12 : 4;

  const inputClass = 'w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-center text-white outline-none focus:border-blue-500';
  const labelClass = 'block text-xs uppercase tracking-[0.15em] text-neutral-400';
  const fieldWrapClass = 'space-y-2 w-full sm:w-40';

  const toggleCamada = (id: CamadaMapa) => {
    if (id === 'franquias') return; // sempre ativa
    setCamadas((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };
  const toggleStatusMotorista = (id: string) => {
    setStatusMotoristaVisiveis((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleComparar = (id: string) => {
    setComparar((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : prev.length < 6 ? [...prev, id] : prev));
  };

  return (
    <div className="p-6 text-white space-y-3">
      <div className="max-w-2xl space-y-0.5">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Flame className="text-orange-400" size={22} /> Mapa de Calor
        </h1>
        <p className="text-sm text-neutral-400">
          Distribuição geográfica real da demanda — servida de snapshots agregados (escala nacional).
        </p>
      </div>

      {/* BARRA DE FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3 space-y-3">
        <div className="flex flex-wrap items-end gap-2.5">
          {isMaster && (
            <div className={fieldWrapClass}>
              <label className={labelClass}>Modo</label>
              <select value={modo} onChange={(e) => setModo(e.target.value as ModoVisualizacao)} className={inputClass}>
                {MODOS_MATRIZ.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          )}

          {isMaster && modo === 'Franquia Específica' && (
            <div className="space-y-2 w-full sm:w-48">
              <label className={labelClass}>Franquia</label>
              <input
                list="mapa-calor-franquias-list"
                value={buscaFranquia || tenants.find((t) => t.id === franquiaId)?.name || ''}
                onChange={(e) => {
                  setBuscaFranquia(e.target.value);
                  const match = tenants.find((t) => t.name === e.target.value);
                  if (match) setFranquiaId(match.id);
                }}
                placeholder="Buscar franquia..."
                className={inputClass}
              />
              <datalist id="mapa-calor-franquias-list">
                {tenantsFiltrados.map((t) => <option key={t.id} value={t.name} />)}
              </datalist>
            </div>
          )}

          <div className={fieldWrapClass}>
            <label className={labelClass}>Período</label>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoFiltro)} className={inputClass}>
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          {periodo === 'Personalizado' && (
            <>
              <div className={fieldWrapClass}>
                <label className={labelClass}>Data Inicial</label>
                <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className={inputClass} />
              </div>
              <div className={fieldWrapClass}>
                <label className={labelClass}>Data Final</label>
                <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className={inputClass} />
              </div>
            </>
          )}

          {modo !== 'Comparativo' && (
            <div className={fieldWrapClass}>
              <label className={labelClass}>Tipo de Visualização</label>
              <select value={tipoVisualizacao} onChange={(e) => setTipoVisualizacao(e.target.value as TipoVisualizacao)} className={inputClass}>
                {TIPOS_VISUALIZACAO.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
        </div>

        {/* CAMADAS (modo mapa) */}
        {modo !== 'Comparativo' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={labelClass}>Camadas</span>
            {CAMADAS.map((c) => {
              const ativo = camadas.includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggleCamada(c.id)}
                  disabled={c.id === 'franquias'}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                    ativo ? 'border-blue-500 bg-blue-500/15 text-white' : 'border-neutral-700 bg-neutral-950 text-neutral-400'
                  } ${c.id === 'franquias' ? 'cursor-default opacity-90' : 'hover:border-blue-400'}`}
                >
                  <span>{c.icone}</span>{c.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Achado 5 — 4 buckets operacionais reais dos motoristas (nunca fabricados) */}
        {modo !== 'Comparativo' && camadas.includes('motoristas') && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={labelClass}>Status do motorista</span>
            {[
              { id: 'DISPONIVEL', label: 'Disponível', icone: '🟢' },
              { id: 'EM_CORRIDA', label: 'Em Corrida', icone: '🟡' },
              { id: 'EM_DESLOCAMENTO', label: 'Em Deslocamento', icone: '🔵' },
              { id: 'OFFLINE', label: 'Offline', icone: '🔴' },
            ].map((s) => {
              const ativo = statusMotoristaVisiveis.has(s.id);
              const contagem = dados?.camadas?.motoristas?.porStatusOperacional?.[s.id as keyof typeof dados.camadas.motoristas.porStatusOperacional];
              return (
                <button
                  key={s.id}
                  onClick={() => toggleStatusMotorista(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                    ativo ? 'border-blue-500 bg-blue-500/15 text-white' : 'border-neutral-700 bg-neutral-950 text-neutral-500'
                  }`}
                >
                  <span>{s.icone}</span>{s.label}{typeof contagem === 'number' ? ` (${contagem})` : ''}
                </button>
              );
            })}
          </div>
        )}

        {/* SELEÇÃO DE FRANQUIAS (modo comparativo) */}
        {modo === 'Comparativo' && (
          <div className="space-y-2">
            <span className={labelClass}>Franquias a comparar (2 a 6) — {comparar.length} selecionada(s)</span>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {tenants.map((t) => {
                const sel = comparar.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => toggleComparar(t.id)}
                    className={`rounded-full border px-3 py-1 text-xs transition ${
                      sel ? 'border-emerald-500 bg-emerald-500/15 text-white' : 'border-neutral-700 bg-neutral-950 text-neutral-400 hover:border-emerald-400'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {meta && (
          <p className="text-[11px] text-neutral-600">
            fonte: <span className="text-neutral-400">{meta.fonte}</span>
            {typeof meta.ms === 'number' && <> · {meta.ms.toFixed(0)}ms</>}
            {meta.cacheHit && <> · cache</>}
            {!!meta.gapDiasAoVivo && <> · {meta.gapDiasAoVivo}d ao vivo</>}
            {meta.uniquesFonte === 'soma-diaria' && <> · únicos: soma diária (cota superior)</>}
            {(() => {
              const cam = dados?.camadas;
              const tot = (c?: { total?: number }) => (typeof c?.total === 'number' ? c.total : 0);
              const m = camadas.includes('motoristas') ? tot(cam?.motoristas) : 0;
              const p = camadas.includes('passageiros') ? tot(cam?.passageiros) : 0;
              if (!m && !p) return null;
              return <> · {m ? `${m.toLocaleString('pt-BR')} 🚗` : ''}{m && p ? ' · ' : ''}{p ? `${p.toLocaleString('pt-BR')} 👤` : ''}{(cam?.motoristas?.tipo === 'clusters' || cam?.passageiros?.tipo === 'clusters') ? ' (clusters)' : ''}</>;
            })()}
          </p>
        )}

        {/* Achados 6/7 — cadastro completo (mesmo offline/sem corrida). Sem
            coordenada de cadastro no schema: contagem real por franquia, nunca
            uma posição fabricada no mapa. */}
        {(camadas.includes('motoristas-cadastrados') || camadas.includes('passageiros-cadastrados')) && (
          <div className="flex flex-wrap gap-2">
            {camadas.includes('motoristas-cadastrados') && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-950 px-3 py-1 text-xs text-neutral-300">
                📋 {(dados?.camadas?.motoristasCadastrados?.total ?? 0).toLocaleString('pt-BR')} motoristas cadastrados
                {isMaster && !tenantIdEscopo ? ' na rede' : ' nesta franquia'}
              </span>
            )}
            {camadas.includes('passageiros-cadastrados') && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-950 px-3 py-1 text-xs text-neutral-300">
                📋 {(dados?.camadas?.passageirosCadastrados?.total ?? 0).toLocaleString('pt-BR')} passageiros cadastrados
                {isMaster && !tenantIdEscopo ? ' na rede' : ' nesta franquia'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ─────────────── MODO COMPARATIVO ─────────────── */}
      {modo === 'Comparativo' ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-sm font-semibold text-neutral-200 mb-3">Comparativo entre Franquias</h2>
          {loading && <p className="text-sm text-neutral-400">Carregando comparativo...</p>}
          {!loading && erro && <p className="text-sm text-red-400">Não foi possível carregar o comparativo.</p>}
          {!loading && !erro && (
            <ComparativoView franquias={comparar.length >= 2 ? (comparativo?.franquias ?? []) : []} />
          )}
        </div>
      ) : (
        <>
          {/* MAPA */}
          <div
            className={
              mapaExpandido
                ? 'fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-neutral-950'
                : 'relative h-[70vh] min-h-[460px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950'
            }
          >
            {apiKey === undefined && (
              <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>
            )}

            {apiKey === null && (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
                <AlertTriangle className="text-amber-400" size={32} />
                <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
                <p className="max-w-sm text-xs text-neutral-500">
                  Configure a chave <code className="rounded bg-neutral-800 px-1.5 py-0.5">GOOGLE_MAPS_API_KEY</code> em Configurações Globais → Integrações.
                </p>
                <button
                  onClick={() => navigate('/plataforma-integracoes/google-maps')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition"
                >
                  Ir para Integrações <ExternalLink size={14} />
                </button>
              </div>
            )}

            {apiKey && !loading && erro && (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
                <AlertTriangle className="text-red-400" size={28} />
                <p className="text-sm font-semibold text-neutral-200">Não foi possível carregar os dados agora</p>
                <p className="max-w-sm text-xs text-neutral-500">Tente novamente em instantes.</p>
              </div>
            )}

            {apiKey && !loading && !erro && dados && (
              <HeatMapView
                apiKey={apiKey}
                center={centro}
                zoom={zoom}
                heatPoints={heatPoints}
                franquias={franquias}
                motoristas={camadas.includes('motoristas') ? dados.camadas?.motoristas : undefined}
                passageiros={camadas.includes('passageiros') ? dados.camadas?.passageiros : undefined}
                statusMotoristaVisiveis={statusMotoristaVisiveis}
                onSelectFranquia={setFranquiaSelecionada}
              />
            )}

            {apiKey && loading && (
              <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando dados reais...</div>
            )}

            {franquiaSelecionada && <DetalhesRegiao franquia={franquiaSelecionada} onClose={() => setFranquiaSelecionada(null)} />}

            <button
              onClick={() => setMapaExpandido((v) => !v)}
              title={mapaExpandido ? 'Sair da tela cheia' : 'Ver mapa em tela cheia'}
              className="absolute bottom-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950/95 text-neutral-300 backdrop-blur transition hover:border-[#0055FF] hover:text-white"
            >
              {mapaExpandido ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>

          {/* RESUMO */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <h2 className="text-sm font-semibold text-neutral-200 mb-3">Resumo Operacional</h2>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <ResumoCard icon={<TrendingUp size={14} />} label="Total de Corridas" value={resumo.totalCorridas.toLocaleString('pt-BR')} />
              <ResumoCard icon={<Users size={14} />} label="Passageiros Envolvidos" value={resumo.totalPassageiros.toLocaleString('pt-BR')} />
              <ResumoCard icon={<Users size={14} />} label="Motoristas Envolvidos" value={resumo.totalMotoristas.toLocaleString('pt-BR')} />
              <ResumoCard icon={<MapPin size={14} />} label="Franquias Ativas" value={String(dados?.totais?.regioesAtivas ?? franquias.length)} />
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              <div className="space-y-2">
                <div className="rounded-lg border border-emerald-800/40 bg-emerald-950/30 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-emerald-400">Franquia Mais Movimentada</p>
                  <p className="text-sm font-semibold text-white">{resumo.maisMovimentada?.nome ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-neutral-500">Franquia Menos Movimentada</p>
                  <p className="text-sm font-semibold text-white">{resumo.menosMovimentada?.nome ?? '—'}</p>
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wide text-neutral-500 mb-2">Top Franquias</p>
                <div className="flex flex-wrap gap-1.5">
                  {top5.length === 0 && <p className="text-sm text-neutral-500">Nenhuma corrida com coordenadas no período.</p>}
                  {top5.map((f, idx) => (
                    <button
                      key={f.tenantId}
                      onClick={() => setFranquiaSelecionada(f)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs hover:border-blue-500 transition"
                    >
                      <span className="text-neutral-400">{idx + 1}º</span>
                      <span className="text-neutral-200">{f.nome}</span>
                      <span className="font-semibold text-white">{f.corridas.toLocaleString('pt-BR')}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <InfoRow label="Maior Pico" value={`${resumo.maisMovimentada?.nome ?? '—'} (${resumo.maisMovimentada?.corridas.toLocaleString('pt-BR') ?? 0})`} />
                <InfoRow label="Horário de Pico" value={resumo.maisMovimentada?.horariosPico[0] ?? '—'} />
                <InfoRow label="Dia Mais Movimentado" value={dados?.diaMaisMovimentado ?? '—'} />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const ResumoCard = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2">
    <div className="flex items-center gap-1.5 text-neutral-500">{icon}<span className="text-[10px] uppercase tracking-wide">{label}</span></div>
    <p className="mt-0.5 text-lg font-bold text-white">{value}</p>
  </div>
);

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2">
    <p className="text-[10px] uppercase tracking-wide text-neutral-500">{label}</p>
    <p className="mt-0.5 text-sm font-semibold text-white truncate">{value}</p>
  </div>
);

export default MapaCalor;
