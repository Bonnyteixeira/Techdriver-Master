import React, { useEffect, useMemo, useState } from "react";
import { Radar, Timer, MapPinned, Layers3, Users2, ToggleRight } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtNum } from "../../../lib/utils";
import { estatisticasMotoristas, listarMotoristas } from "../../../services/motoristas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import {
  metodosService, regrasCategoriaService, configRaioService, configExcecoesService, configuracoesGeraisService,
  MetodosConfig, RegraCategoria, ConfigRaio, ConfigExcecoes, ConfiguracoesGerais, METODOS,
} from "../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart from "../../financeiro/components/MiniBarChart";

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
    setLoading(true);
    (async () => {
      const cats = await serviceCategoriesService.list(rede.tenantId).catch(() => []);
      const [rg, mt, rd, ex, gr, statsMot] = await Promise.all([
        regrasCategoriaService.list(rede.tenantId, cats),
        metodosService.get(rede.tenantId),
        configRaioService.get(rede.tenantId),
        configExcecoesService.get(rede.tenantId),
        configuracoesGeraisService.get(rede.tenantId),
        estatisticasMotoristas(rede.tenantId),
      ]);
      setCategorias(cats);
      setRegras(rg);
      setMetodos(mt);
      setRaio(rd);
      setExcecoes(ex);
      setGerais(gr);

      if (ex.exigeOnline) {
        const motRes = await listarMotoristas({ tenantId: rede.tenantId, status: "ATIVO", limit: 500 });
        setMotoristasElegiveis(motRes.data.filter((m) => m.onlineStatus === "ONLINE").length);
      } else {
        setMotoristasElegiveis(statsMot.ativos);
      }
      setLoading(false);
    })();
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

  const categoriasPorMetodo = useMemo(() => {
    const mapa = new Map<string, number>();
    regras.forEach((r) => {
      const label = METODOS.find((m) => m.value === r.metodo)?.label.split(" (")[0] ?? r.metodo;
      mapa.set(label, (mapa.get(label) ?? 0) + 1);
    });
    return Array.from(mapa.entries()).map(([label, value]) => ({ label, value }));
  }, [regras]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader title="Central de Despacho" subtitle="Regras de distribuição de corridas configuráveis por formulário — sem código, sem suporte técnico." />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={<Radar size={18} />} label="Método Ativo" value={loading || !metodos ? "—" : METODOS.find((m) => m.value === metodos.metodoAtivo)?.label.split(" (")[0]} accent="text-[#3C82FF]" />
        <StatTile icon={<Timer size={18} />} label="Tempo Médio de Aceite" value={loading ? "—" : `${tempoMedioAceite.toFixed(0)}s`} accent="text-amber-400" />
        <StatTile icon={<MapPinned size={18} />} label="Raio Médio Utilizado" value={loading ? "—" : `${raioMedio.toFixed(1)} km`} accent="text-sky-400" />
        <StatTile icon={<Layers3 size={18} />} label="Categorias Configuradas" value={loading ? "—" : `${categoriasConfiguradas}/${categorias.length}`} accent="text-purple-400" />
        <StatTile icon={<Users2 size={18} />} label="Motoristas Elegíveis" value={loading ? "—" : fmtNum(motoristasElegiveis)} accent="text-emerald-400" />
        <StatTile icon={<ToggleRight size={18} />} label="Configurações Ativas" value={loading ? "—" : fmtNum(configuracoesAtivas)} accent="text-red-400" />
      </div>

      <SectionCard title="Resumo Operacional">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile icon={<Radar size={16} />} label="Método Principal" value={loading || !metodos ? "—" : METODOS.find((m) => m.value === metodos.metodoAtivo)?.label.split(" (")[0]} />
          <StatTile icon={<Timer size={16} />} label="Tempo de Aceite" value={loading || !gerais ? "—" : `${gerais.tempoPadraoAceiteSeg}s`} />
          <StatTile icon={<MapPinned size={16} />} label="Raio Inicial" value={loading || !raio ? "—" : `${raio.raioInicialKm} km`} />
          <StatTile icon={<MapPinned size={16} />} label="Raio Máximo" value={loading || !raio ? "—" : `${raio.raioMaximoKm} km`} />
        </div>
      </SectionCard>

      <SectionCard title="Categorias por Método" description="Distribuição das categorias configuradas entre os métodos de despacho.">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : categoriasPorMetodo.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhuma categoria configurada ainda.</p> : <MiniBarChart data={categoriasPorMetodo} formatValue={(v) => fmtNum(v)} />}
      </SectionCard>
    </div>
  );
};

export default CentralDespachoDashboard;
