import React, { useEffect, useMemo, useState } from "react";
import { LayoutDashboard, Radar, Timer, MapPinned, Layers3, Users2, ToggleRight } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtNum } from "../../../lib/utils";
import { estatisticasMotoristas, listarMotoristas } from "../../../services/motoristas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import {
  metodosService, regrasCategoriaService, configRaioService, configExcecoesService, configuracoesGeraisService,
  MetodosConfig, RegraCategoria, ConfigRaio, ConfigExcecoes, ConfiguracoesGerais, METODOS, MetodoDistribuicao,
} from "../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, StatTile, METODO_COR } from "../components/shared";
import { DonutBreakdown } from "../../../components/ui/donut-breakdown";

const CentralDespachoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [regras, setRegras] = useState<RegraCategoria[]>([]);
  const [metodos, setMetodos] = useState<MetodosConfig | null>(null);
  const [raio, setRaio] = useState<ConfigRaio | null>(null);
  const [excecoes, setExcecoes] = useState<ConfigExcecoes | null>(null);
  const [gerais, setGerais] = useState<ConfiguracoesGerais | null>(null);
  const [motoristasElegiveis, setMotoristasElegiveis] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const cats = await serviceCategoriesService.list(rede.tenantId).catch(() => []);
      const [rg, mt, rd, ex, gr, statsMot] = await Promise.all([
        regrasCategoriaService.list(rede.tenantId),
        metodosService.get(rede.tenantId),
        configRaioService.get(rede.tenantId),
        configExcecoesService.get(rede.tenantId),
        configuracoesGeraisService.get(rede.tenantId),
        estatisticasMotoristas(rede.tenantId),
      ]);
      let elegiveis = statsMot.ativos;
      if (ex.exigeOnline) {
        const motRes = await listarMotoristas({ tenantId: rede.tenantId, status: "ATIVO", limit: 500 });
        elegiveis = motRes.data.filter((m) => m.onlineStatus === "ONLINE").length;
      }
      if (!ativo) return;
      setCategorias(cats);
      setRegras(rg);
      setMetodos(mt);
      setRaio(rd);
      setExcecoes(ex);
      setGerais(gr);
      setMotoristasElegiveis(elegiveis);
      setLoading(false);
    })();
    return () => { ativo = false; };
  }, [rede.tenantId]);

  const tempoMedioAceite = useMemo(() => regras.length > 0 ? regras.reduce((s, r) => s + r.tempoAceiteSeg, 0) / regras.length : gerais?.tempoPadraoAceiteSeg ?? 0, [regras, gerais]);
  const raioMedio = useMemo(() => regras.length > 0 ? regras.reduce((s, r) => s + r.raioInicialKm, 0) / regras.length : raio?.raioInicialKm ?? 0, [regras, raio]);
  const categoriasConfiguradas = regras.filter((r) => r.ativo).length;

  const configuracoesAtivas = useMemo(() => {
    if (!metodos || !excecoes || !gerais) return 0;
    const flags = [
      metodos.ofertaAberta.ativo, metodos.ofertaAberta.expandirAutomaticamente, metodos.favorito.ativo,
      excecoes.exigeOnline, excecoes.exigeAprovado, excecoes.exigeVeiculoAprovado, excecoes.exigeDocumentacaoValida,
      excecoes.exigeCnhValida, excecoes.semBloqueiosAdministrativos, excecoes.semSuspensaoOperacional,
      gerais.expansaoAutomatica, gerais.cancelarAutomaticamenteExpiradas, gerais.reencaminharRecusadas,
      gerais.expandirBuscaAutomaticamente, gerais.registrarHistoricoDistribuicao,
    ];
    return flags.filter(Boolean).length;
  }, [metodos, excecoes, gerais]);

  // Composição parte-do-todo: cada categoria configurada usa exatamente um
  // método. Só entram métodos com ≥1 categoria — a lista completa das opções
  // vive em "Métodos de Distribuição". Cor por método = METODO_COR (padrão do
  // módulo, sempre acompanhada do rótulo).
  const categoriasPorMetodo = useMemo(() => {
    const mapa = new Map<MetodoDistribuicao, number>();
    regras.forEach((r) => { mapa.set(r.metodo, (mapa.get(r.metodo) ?? 0) + 1); });
    return METODOS
      .filter((m) => mapa.has(m.value))
      .map((m) => ({ label: m.label.split(" (")[0], value: mapa.get(m.value) ?? 0, color: METODO_COR[m.value] }));
  }, [regras]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader
        icon={<LayoutDashboard size={20} />}
        title="Central de Despacho"
        subtitle="Regras de distribuição de corridas configuráveis por formulário — sem código, sem suporte técnico."
      />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Radar size={18} />} label="Método Ativo" value={loading || !metodos ? "—" : METODOS.find((m) => m.value === metodos.metodoAtivo)?.label.split(" (")[0]} accent="#3C82FF" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio de Aceite" value={loading ? "—" : `${tempoMedioAceite.toFixed(0)}s`} accent="#F59E0B" />
        <StatTile icon={<MapPinned size={18} />} label="Raio Médio Utilizado" value={loading ? "—" : `${raioMedio.toFixed(1)} km`} accent="#38BDF8" />
        <StatTile icon={<Layers3 size={18} />} label="Categorias Config." value={loading ? "—" : `${categoriasConfiguradas}/${categorias.length}`} accent="#A855F7" />
        <StatTile icon={<Users2 size={18} />} label="Motoristas Elegíveis" value={loading ? "—" : fmtNum(motoristasElegiveis)} accent="#00C896" />
        <StatTile icon={<ToggleRight size={18} />} label="Configurações Ativas" value={loading ? "—" : fmtNum(configuracoesAtivas)} accent="#EF4444" />
      </div>

      <SectionCard title="Resumo Operacional" description="Padrões da rede aplicados quando uma categoria não define regra própria." accent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon={<Radar size={16} />} label="Método Principal" accent="#3C82FF" value={loading || !metodos ? "—" : METODOS.find((m) => m.value === metodos.metodoAtivo)?.label.split(" (")[0]} />
          <StatTile icon={<Timer size={16} />} label="Tempo de Aceite" accent="#F59E0B" value={loading || !gerais ? "—" : `${gerais.tempoPadraoAceiteSeg}s`} />
          <StatTile icon={<MapPinned size={16} />} label="Raio Inicial" accent="#38BDF8" value={loading || !raio ? "—" : `${raio.raioInicialKm} km`} />
          <StatTile icon={<MapPinned size={16} />} label="Raio Máximo" accent="#38BDF8" value={loading || !raio ? "—" : `${raio.raioMaximoKm} km`} />
        </div>
      </SectionCard>

      <SectionCard title="Categorias por Método" description="Como as categorias configuradas se distribuem entre os métodos de despacho." accent="#A855F7">
        {loading
          ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          : <DonutBreakdown
              data={categoriasPorMetodo}
              unidade="categorias"
              leaderNoun="Método"
              formatValue={(v) => `${v.toLocaleString("pt-BR")} ${v === 1 ? "categoria" : "categorias"}`}
              emptyLabel="Nenhuma categoria configurada ainda."
            />}
      </SectionCard>
    </div>
  );
};

export default CentralDespachoDashboard;
