import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ExternalLink, Flame, Maximize2, MapPin, Minimize2, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { serviceCategoriesService, ServiceCategory } from '../../../services/service-categories.service';
import { settingsService } from '../../../services/settings.service';
import {
  buildHeatPoints,
  buildRegioes,
  categoriaMaisUsada,
  FRANQUIAS,
  PERIODOS,
  PeriodoFiltro,
  RegiaoStats,
  TIPOS_VISUALIZACAO,
  TipoVisualizacao,
  topRegioes,
} from './data';
import HeatMapView from './HeatMapView';
import DetalhesRegiao from './DetalhesRegiao';

type Visualizacao = 'Toda a Rede' | 'Franquia Específica';

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

const MapaCalor: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isFranchisee = user?.role === 'FRANCHISEE';

  // Franqueado enxerga apenas a própria franquia — nunca a rede inteira nem outras franquias.
  const minhaFranquia = useMemo(
    () => FRANQUIAS[hashSeed(user?.tenantId ?? 'default') % FRANQUIAS.length],
    [user?.tenantId]
  );

  const [visualizacao, setVisualizacao] = useState<Visualizacao>(isFranchisee ? 'Franquia Específica' : 'Toda a Rede');
  const [franquiaId, setFranquiaId] = useState<string>(isFranchisee ? minhaFranquia.id : FRANQUIAS[0].id);
  const [buscaFranquia, setBuscaFranquia] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('Últimos 7 Dias');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [tipoVisualizacao, setTipoVisualizacao] = useState<TipoVisualizacao>('Todas as Corridas');
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas');
  const [regiaoSelecionada, setRegiaoSelecionada] = useState<RegiaoStats | null>(null);
  const [mapaExpandido, setMapaExpandido] = useState(false);

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!mapaExpandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapaExpandido(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapaExpandido]);

  useEffect(() => {
    serviceCategoriesService.list(user?.tenantId ?? undefined, true).then(setCategories).catch(() => setCategories([]));
    settingsService
      .getAll()
      .then((settings) => setApiKey(settings.GOOGLE_MAPS_API_KEY || null))
      .catch(() => setApiKey(null));
  }, [user?.tenantId]);

  const franquiasVisiveis = isFranchisee ? [minhaFranquia] : FRANQUIAS;

  const franquiasFiltradas = useMemo(
    () => franquiasVisiveis.filter((f) => f.nome.toLowerCase().includes(buscaFranquia.toLowerCase())),
    [franquiasVisiveis, buscaFranquia]
  );

  const franquiasEscopo = useMemo(() => {
    if (isFranchisee) return [minhaFranquia];
    if (visualizacao === 'Franquia Específica') {
      const selecionada = FRANQUIAS.find((f) => f.id === franquiaId);
      return selecionada ? [selecionada] : FRANQUIAS;
    }
    return FRANQUIAS;
  }, [isFranchisee, minhaFranquia, visualizacao, franquiaId]);

  const categoriaNomes = categories.map((c) => c.name);

  const regioes = useMemo(
    () => buildRegioes(franquiasEscopo, periodo, categoriaNomes),
    [franquiasEscopo, periodo, categoriaNomes.join('|')]
  );

  const metric = (r: RegiaoStats): number => {
    const base = tipoVisualizacao === 'Corridas Finalizadas' ? r.finalizadas : tipoVisualizacao === 'Corridas Canceladas' ? r.canceladas : r.corridas;
    if (categoriaFiltro === 'Todas') return base;
    const catShare = r.categorias[categoriaFiltro] ?? 0;
    return Math.round(base * (catShare / (r.corridas || 1)));
  };

  const heatPoints = useMemo(() => buildHeatPoints(regioes, metric), [regioes, tipoVisualizacao, categoriaFiltro]);

  const resumo = useMemo(() => {
    const totalCorridas = regioes.reduce((s, r) => s + r.corridas, 0);
    const totalPassageiros = regioes.reduce((s, r) => s + r.passageirosAtivos, 0);
    const totalMotoristas = regioes.reduce((s, r) => s + r.motoristasAtivos, 0);
    const ranked = [...regioes].sort((a, b) => b.corridas - a.corridas);
    return {
      totalCorridas,
      totalPassageiros,
      totalMotoristas,
      maisMovimentada: ranked[0],
      menosMovimentada: ranked[ranked.length - 1],
    };
  }, [regioes]);

  // Com mais de uma franquia em escopo, agrega por nome de região (Centro, Zona Norte...)
  // em vez de listar a mesma região repetida uma vez por franquia.
  const top5 = useMemo(() => {
    if (franquiasEscopo.length <= 1) {
      return topRegioes(regioes, 5).map((r) => ({ nome: r.nome, corridas: r.corridas, representante: r }));
    }
    const somaPorNome = new Map<string, number>();
    regioes.forEach((r) => somaPorNome.set(r.nome, (somaPorNome.get(r.nome) ?? 0) + r.corridas));
    return Array.from(somaPorNome.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([nome, corridas]) => ({
        nome,
        corridas,
        representante: regioes.filter((r) => r.nome === nome).sort((a, b) => b.corridas - a.corridas)[0],
      }));
  }, [regioes, franquiasEscopo.length]);
  const catMaisUsada = useMemo(() => categoriaMaisUsada(regioes), [regioes]);

  const centro = useMemo(() => {
    if (visualizacao === 'Franquia Específica' || isFranchisee) {
      const f = franquiasEscopo[0];
      return { lat: f.lat, lng: f.lng };
    }
    const lat = FRANQUIAS.reduce((s, f) => s + f.lat, 0) / FRANQUIAS.length;
    const lng = FRANQUIAS.reduce((s, f) => s + f.lng, 0) / FRANQUIAS.length;
    return { lat, lng };
  }, [visualizacao, isFranchisee, franquiasEscopo]);

  const zoom = visualizacao === 'Franquia Específica' || isFranchisee ? 12 : 4;

  const inputClass = 'w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-center text-white outline-none focus:border-blue-500';
  const labelClass = 'block text-xs uppercase tracking-[0.15em] text-neutral-400';
  const fieldWrapClass = 'space-y-2 w-full sm:w-40';

  return (
    <div className="p-6 text-white space-y-3">
      <div className="max-w-2xl space-y-0.5">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Flame className="text-orange-400" size={22} /> Mapa de Calor
        </h1>
        <p className="text-sm text-neutral-400">Visualize a distribuição geográfica da demanda da plataforma.</p>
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
                list="franquias-list"
                value={buscaFranquia || FRANQUIAS.find((f) => f.id === franquiaId)?.nome || ''}
                onChange={(e) => {
                  setBuscaFranquia(e.target.value);
                  const match = FRANQUIAS.find((f) => f.nome === e.target.value);
                  if (match) setFranquiaId(match.id);
                }}
                placeholder="Buscar franquia..."
                className={inputClass}
              />
              <datalist id="franquias-list">
                {franquiasFiltradas.map((f) => (
                  <option key={f.id} value={f.nome} />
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

          <div className={fieldWrapClass}>
            <label className={labelClass}>Categoria</label>
            <select
              value={categoriaFiltro}
              onChange={(e) => setCategoriaFiltro(e.target.value)}
              className={inputClass}
            >
              <option value="Todas">Todas</option>
              {categoryOptions(categories)}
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

        {apiKey && (
          <HeatMapView
            apiKey={apiKey}
            center={centro}
            zoom={zoom}
            heatPoints={heatPoints}
            regioes={regioes}
            onSelectRegiao={setRegiaoSelecionada}
          />
        )}

        {regiaoSelecionada && <DetalhesRegiao regiao={regiaoSelecionada} onClose={() => setRegiaoSelecionada(null)} />}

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
          <ResumoCard icon={<Users size={14} />} label="Passageiros" value={resumo.totalPassageiros.toLocaleString('pt-BR')} />
          <ResumoCard icon={<Users size={14} />} label="Motoristas" value={resumo.totalMotoristas.toLocaleString('pt-BR')} />
          <ResumoCard icon={<MapPin size={14} />} label="Regiões Ativas" value={String(regioes.length)} />
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          <div className="space-y-2">
            <div className="rounded-lg border border-emerald-800/40 bg-emerald-950/30 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-emerald-400">Região Mais Movimentada</p>
              <p className="text-sm font-semibold text-white">{resumo.maisMovimentada?.nome} · {resumo.maisMovimentada?.franquiaNome}</p>
            </div>
            <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-neutral-500">Região Menos Movimentada</p>
              <p className="text-sm font-semibold text-white">{resumo.menosMovimentada?.nome} · {resumo.menosMovimentada?.franquiaNome}</p>
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wide text-neutral-500 mb-2">Top Regiões</p>
            <div className="flex flex-wrap gap-1.5">
              {top5.map((r, idx) => (
                <button
                  key={r.nome}
                  onClick={() => setRegiaoSelecionada(r.representante)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs hover:border-blue-500 transition"
                >
                  <span className="text-neutral-400">{idx + 1}º</span>
                  <span className="text-neutral-200">{r.nome}</span>
                  <span className="font-semibold text-white">{r.corridas.toLocaleString('pt-BR')}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <InfoRow label="Maior Pico" value={`${resumo.maisMovimentada?.nome ?? '—'} (${resumo.maisMovimentada?.corridas.toLocaleString('pt-BR') ?? 0})`} />
            <InfoRow label="Horário de Pico" value="17h às 20h" />
            <InfoRow label="Dia Mais Movimentado" value="Sexta-feira" />
            <InfoRow label="Categoria Mais Usada" value={catMaisUsada} />
          </div>
        </div>
      </div>
    </div>
  );
};

function categoryOptions(categories: ServiceCategory[]) {
  const names = categories.length > 0 ? categories.map((c) => c.name) : ['Econômico', 'Executivo', 'Premium', 'SUV', 'Moto'];
  return names.map((name) => (
    <option key={name} value={name}>{name}</option>
  ));
}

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
