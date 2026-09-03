import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ExternalLink, Flame, Maximize2, MapPin, Minimize2, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { settingsService } from '../../../services/settings.service';
import { listarTenants, Tenant } from '../../../services/tenants.service';
import {
  FranquiaHeatStats,
  HeatmapData,
  mapaCalorService,
  PERIODOS,
  PeriodoFiltro,
  TIPOS_VISUALIZACAO,
  TipoVisualizacao,
} from '../../../services/mapa-calor.service';
import HeatMapView from './HeatMapView';
import DetalhesRegiao from './DetalhesRegiao';

type Visualizacao = 'Toda a Rede' | 'Franquia Específica';

const CENTRO_BRASIL = { lat: -14.235, lng: -51.9253 };

const MapaCalor: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isFranchisee = user?.role === 'FRANCHISEE';
  const isMaster = ['MASTER_ADMIN', 'SUPER_ADMIN', 'AUDITOR_ADMIN'].includes(user?.role ?? '');

  const [visualizacao, setVisualizacao] = useState<Visualizacao>(isFranchisee ? 'Franquia Específica' : 'Toda a Rede');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [franquiaId, setFranquiaId] = useState<string>('');
  const [buscaFranquia, setBuscaFranquia] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('Últimos 7 Dias');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [tipoVisualizacao, setTipoVisualizacao] = useState<TipoVisualizacao>('Todas as Corridas');
  const [franquiaSelecionada, setFranquiaSelecionada] = useState<FranquiaHeatStats | null>(null);
  const [mapaExpandido, setMapaExpandido] = useState(false);

  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [dados, setDados] = useState<HeatmapData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!mapaExpandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapaExpandido(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapaExpandido]);

  useEffect(() => {
    settingsService
      .getAll()
      .then((settings) => setApiKey(settings.GOOGLE_MAPS_API_KEY || null))
      .catch(() => setApiKey(null));
  }, []);

  useEffect(() => {
    if (!isMaster) return;
    listarTenants().then(setTenants).catch(() => setTenants([]));
  }, [isMaster]);

  const tenantIdEscopo = isFranchisee ? (user?.tenantId ?? undefined) : visualizacao === 'Franquia Específica' ? (franquiaId || undefined) : undefined;

  useEffect(() => {
    setLoading(true);
    mapaCalorService
      .getHeatmapData({
        tenantId: tenantIdEscopo,
        periodo,
        dataInicial: periodo === 'Personalizado' ? dataInicial : undefined,
        dataFinal: periodo === 'Personalizado' ? dataFinal : undefined,
        tipoVisualizacao,
      })
      .then(setDados)
      .catch(() => setDados({ points: [], franquias: [], totais: { corridas: 0, finalizadas: 0, canceladas: 0, motoristasEnvolvidos: 0, passageirosEnvolvidos: 0, regioesAtivas: 0 }, diaMaisMovimentado: null }))
      .finally(() => setLoading(false));
  }, [tenantIdEscopo, periodo, dataInicial, dataFinal, tipoVisualizacao]);

  const tenantsFiltrados = useMemo(
    () => tenants.filter((t) => t.name.toLowerCase().includes(buscaFranquia.toLowerCase())),
    [tenants, buscaFranquia]
  );

  const franquias = useMemo(() => dados?.franquias ?? [], [dados]);
  const heatPoints = useMemo(() => dados?.points ?? [], [dados]);

  const resumo = useMemo(() => {
    const totalCorridas = franquias.reduce((s, f) => s + f.corridas, 0);
    const totalPassageiros = franquias.reduce((s, f) => s + f.passageirosEnvolvidos, 0);
    const totalMotoristas = franquias.reduce((s, f) => s + f.motoristasEnvolvidos, 0);
    const ranked = [...franquias].sort((a, b) => b.corridas - a.corridas);
    return {
      totalCorridas,
      totalPassageiros,
      totalMotoristas,
      maisMovimentada: ranked[0],
      menosMovimentada: ranked[ranked.length - 1],
    };
  }, [franquias]);

  const top5 = useMemo(() => [...franquias].sort((a, b) => b.corridas - a.corridas).slice(0, 5), [franquias]);

  const centro = useMemo(() => {
    if (franquias.length === 0) return CENTRO_BRASIL;
    if (franquias.length === 1) return franquias[0].centro;
    const lat = franquias.reduce((s, f) => s + f.centro.lat, 0) / franquias.length;
    const lng = franquias.reduce((s, f) => s + f.centro.lng, 0) / franquias.length;
    return { lat, lng };
  }, [franquias]);

  const zoom = franquias.length === 1 ? 12 : franquias.length === 0 ? 4 : 4;

  const inputClass = 'w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-center text-white outline-none focus:border-blue-500';
  const labelClass = 'block text-xs uppercase tracking-[0.15em] text-neutral-400';
  const fieldWrapClass = 'space-y-2 w-full sm:w-40';

  return (
    <div className="p-6 text-white space-y-3">
      <div className="max-w-2xl space-y-0.5">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Flame className="text-orange-400" size={22} /> Mapa de Calor
        </h1>
        <p className="text-sm text-neutral-400">Visualize a distribuição geográfica real da demanda da plataforma.</p>
      </div>

      {/* BARRA DE FILTROS COMPACTA */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          {!isFranchisee && (
            <div className={fieldWrapClass}>
              <label className={labelClass}>Visualização</label>
              <select
                value={visualizacao}
                onChange={(e) => setVisualizacao(e.target.value as Visualizacao)}
                className={inputClass}
              >
                <option value="Toda a Rede">Toda a Rede</option>
                <option value="Franquia Específica">Franquia Específica</option>
              </select>
            </div>
          )}

          {!isFranchisee && visualizacao === 'Franquia Específica' && (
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
                {tenantsFiltrados.map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
              </datalist>
            </div>
          )}

          <div className={fieldWrapClass}>
            <label className={labelClass}>Período</label>
            <select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as PeriodoFiltro)}
              className={inputClass}
            >
              {PERIODOS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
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

          <div className={fieldWrapClass}>
            <label className={labelClass}>Tipo de Visualização</label>
            <select
              value={tipoVisualizacao}
              onChange={(e) => setTipoVisualizacao(e.target.value as TipoVisualizacao)}
              className={inputClass}
            >
              {TIPOS_VISUALIZACAO.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* MAPA — ELEMENTO PRINCIPAL DA TELA */}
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
              Configure a chave <code className="rounded bg-neutral-800 px-1.5 py-0.5">GOOGLE_MAPS_API_KEY</code> em Configurações Globais → Integrações para ativar o Mapa de Calor.
            </p>
            <button
              onClick={() => navigate('/plataforma-integracoes/google-maps')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition"
            >
              Ir para Integrações <ExternalLink size={14} />
            </button>
          </div>
        )}

        {apiKey && !loading && dados && (
          <HeatMapView
            apiKey={apiKey}
            center={centro}
            zoom={zoom}
            heatPoints={heatPoints}
            franquias={franquias}
            onSelectFranquia={setFranquiaSelecionada}
          />
        )}

        {apiKey && loading && (
          <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando dados reais de corridas...</div>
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

      {/* RESUMO OPERACIONAL — abaixo do mapa, compacto */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-200 mb-3">Resumo Operacional</h2>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ResumoCard icon={<TrendingUp size={14} />} label="Total de Corridas" value={resumo.totalCorridas.toLocaleString('pt-BR')} />
          <ResumoCard icon={<Users size={14} />} label="Passageiros Envolvidos" value={resumo.totalPassageiros.toLocaleString('pt-BR')} />
          <ResumoCard icon={<Users size={14} />} label="Motoristas Envolvidos" value={resumo.totalMotoristas.toLocaleString('pt-BR')} />
          <ResumoCard icon={<MapPin size={14} />} label="Franquias Ativas" value={String(franquias.length)} />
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
