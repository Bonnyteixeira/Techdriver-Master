import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, ExternalLink, Flame, MapPin, TrendingUp, Users } from 'lucide-react';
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
  const [painelAberto, setPainelAberto] = useState(true);
  const [regiaoSelecionada, setRegiaoSelecionada] = useState<RegiaoStats | null>(null);

  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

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

  return (
    <div className="p-6 text-white space-y-5">
      <div className="max-w-2xl space-y-1">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Flame className="text-orange-400" size={22} /> Mapa de Calor
        </h1>
        <p className="text-sm text-neutral-400">Visualize a distribuição geográfica da demanda da plataforma.</p>
      </div>

      {/* PAINEL DE FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex flex-wrap items-end gap-3">
          {!isFranchisee && (
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Visualização</label>
              <select
                value={visualizacao}
                onChange={(e) => setVisualizacao(e.target.value as Visualizacao)}
                className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
              >
                <option value="Toda a Rede">Toda a Rede</option>
                <option value="Franquia Específica">Franquia Específica</option>
              </select>
            </div>
          )}

          {!isFranchisee && visualizacao === 'Franquia Específica' && (
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Franquia</label>
              <input
                list="franquias-list"
                value={buscaFranquia || FRANQUIAS.find((f) => f.id === franquiaId)?.nome || ''}
                onChange={(e) => {
                  setBuscaFranquia(e.target.value);
                  const match = FRANQUIAS.find((f) => f.nome === e.target.value);
                  if (match) setFranquiaId(match.id);
                }}
                placeholder="Buscar franquia..."
                className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 min-w-[220px]"
              />
              <datalist id="franquias-list">
                {franquiasFiltradas.map((f) => (
                  <option key={f.id} value={f.nome} />
                ))}
              </datalist>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Período</label>
            <select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as PeriodoFiltro)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            >
              {PERIODOS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          {periodo === 'Personalizado' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial</label>
                <input type="date" value={dataInicial} onChange={(e) => setDataInicial(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final</label>
                <input type="date" value={dataFinal} onChange={(e) => setDataFinal(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Visualização</label>
            <select
              value={tipoVisualizacao}
              onChange={(e) => setTipoVisualizacao(e.target.value as TipoVisualizacao)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            >
              {TIPOS_VISUALIZACAO.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select
              value={categoriaFiltro}
              onChange={(e) => setCategoriaFiltro(e.target.value)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="Todas">Todas</option>
              {categoryOptions(categories)}
            </select>
          </div>
        </div>
      </div>

      {/* MAPA + PAINEL LATERAL */}
      <div className="relative flex h-[640px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        {/* PAINEL LATERAL RECOLHÍVEL */}
        <div className={`relative h-full shrink-0 overflow-y-auto border-r border-neutral-800 bg-neutral-900 transition-all duration-300 ${painelAberto ? 'w-80' : 'w-0'}`}>
          {painelAberto && (
            <div className="w-80 p-4 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-neutral-200 mb-3">Resumo Operacional</h2>
                <div className="grid grid-cols-2 gap-2">
                  <ResumoCard icon={<TrendingUp size={14} />} label="Total de Corridas" value={resumo.totalCorridas.toLocaleString('pt-BR')} />
                  <ResumoCard icon={<Users size={14} />} label="Passageiros" value={resumo.totalPassageiros.toLocaleString('pt-BR')} />
                  <ResumoCard icon={<Users size={14} />} label="Motoristas" value={resumo.totalMotoristas.toLocaleString('pt-BR')} />
                  <ResumoCard icon={<MapPin size={14} />} label="Regiões Ativas" value={String(regioes.length)} />
                </div>
                <div className="mt-2 space-y-2">
                  <div className="rounded-lg border border-emerald-800/40 bg-emerald-950/30 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-emerald-400">Região Mais Movimentada</p>
                    <p className="text-sm font-semibold text-white mt-0.5">{resumo.maisMovimentada?.nome} · {resumo.maisMovimentada?.franquiaNome}</p>
                  </div>
                  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-neutral-500">Região Menos Movimentada</p>
                    <p className="text-sm font-semibold text-white mt-0.5">{resumo.menosMovimentada?.nome} · {resumo.menosMovimentada?.franquiaNome}</p>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-neutral-200 mb-3">Top Regiões</h2>
                <div className="space-y-2">
                  {top5.map((r, idx) => (
                    <button
                      key={r.nome}
                      onClick={() => setRegiaoSelecionada(r.representante)}
                      className="w-full flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-left text-sm hover:border-blue-500 transition"
                    >
                      <span className="text-neutral-300">{idx + 1}º {r.nome}</span>
                      <span className="font-semibold text-white">{r.corridas.toLocaleString('pt-BR')}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-neutral-200 mb-3">Estatísticas Visuais</h2>
                <div className="space-y-2">
                  <InfoRow label="Maior Pico de Demanda" value={`${resumo.maisMovimentada?.nome} (${resumo.maisMovimentada?.corridas.toLocaleString('pt-BR')})`} />
                  <InfoRow label="Horário de Maior Movimento" value="17h às 20h" />
                  <InfoRow label="Dia Mais Movimentado" value="Sexta-feira" />
                  <InfoRow label="Categoria Mais Utilizada" value={catMaisUsada} />
                </div>
              </div>
            </div>
          )}

          <button
            onClick={() => setPainelAberto((v) => !v)}
            className="absolute -right-4 top-4 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-blue-500 hover:text-white transition shadow-md"
          >
            {painelAberto ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>

        {/* MAPA */}
        <div className="relative flex-1">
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
                onClick={() => navigate('/sistema-configuracoes/configuracoes-globais/integracoes')}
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
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
    <div className="flex items-center gap-1.5 text-neutral-500">{icon}<span className="text-[10px] uppercase tracking-wide">{label}</span></div>
    <p className="mt-1 text-lg font-bold text-white">{value}</p>
  </div>
);

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2.5">
    <p className="text-[11px] uppercase tracking-wide text-neutral-500">{label}</p>
    <p className="mt-0.5 text-sm font-semibold text-white">{value}</p>
  </div>
);

export default MapaCalor;
