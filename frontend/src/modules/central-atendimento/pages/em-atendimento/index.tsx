import React, { useMemo, useState } from "react";
import { Download, Eye, Route, Radio, Hourglass, Navigation, CarFront, Layers, ListChecks, Phone } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { centralAtendimentoService, Atendimento, exportarAtendimentosCsv } from "../../../../services/central-atendimento.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import {
  CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CorridaAtendimentoStatusBadge, CanalBadge, STATUS_ATENDIMENTO_LABEL, STATUS_ATENDIMENTO_HEX,
  SectionCard, StatTile, DistribuicaoBarras, Avatar, IconAction, LinhaEstado, Paginacao, usePaginacao, tabelaCls, btnSecundario, corDoIndice, DemoBadge, ACCENT,
} from "../../components/shared";
import { DEMO_ATIVO, DEMO_ATENDIMENTOS, DEMO_CATEGORIA_POR_ID, DEMO_MOTORISTA_POR_CORRIDA } from "../../components/demo-data";
import VisualizarCorridaModal from "../../../corridas-tempo-real/components/VisualizarCorridaModal";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const ATIVOS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const AGUARDANDO: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA"];
const A_CAMINHO: CorridaStatus[] = ["MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU"];
const PAGE_SIZE = 10;

const CorridasEmAtendimento: React.FC = () => {
  const rede = useRedeVisao();
  const [atendimentos, setAtendimentos] = useState<Atendimento[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  const [statusFiltro, setStatusFiltro] = useState<CorridaStatus | "TODOS">("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");

  const { loading } = useCarregamento(() => {
    if (DEMO_ATIVO) {
      setAtendimentos(DEMO_ATENDIMENTOS);
      return Promise.resolve();
    }
    return Promise.all([
      centralAtendimentoService.listarAtendimentos({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
      serviceCategoriesService.list(rede.tenantId).catch(() => []),
    ]).then(([a, c, m, cat]) => {
      setAtendimentos(a.data);
      setCorridas(c.data);
      setMotoristas(m.data);
      setCategorias(cat);
    });
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const corridaPorId = useMemo(() => new Map(corridas.map((c) => [c.id, c])), [corridas]);
  const catPorId = useMemo(() => (DEMO_ATIVO ? DEMO_CATEGORIA_POR_ID : new Map(categorias.map((c) => [c.id, c.name]))), [categorias]);

  const categoriaDe = (a: Atendimento) => (a.categoriaId ? catPorId.get(a.categoriaId) ?? null : null);
  const motoristaNome = (a: Atendimento): string | null => {
    if (DEMO_ATIVO) return DEMO_MOTORISTA_POR_CORRIDA.get(a.corridaId) ?? null;
    const c = corridaPorId.get(a.corridaId);
    return c?.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? null : null;
  };

  const emAtendimento = useMemo(
    () => atendimentos.filter((a) => a.status === "ATIVO" && a.tipoDestino === "CORRIDA" && a.corridaStatus && ATIVOS.includes(a.corridaStatus)),
    [atendimentos]
  );

  const categoriasDisponiveis = useMemo(
    () => Array.from(new Set(emAtendimento.map((a) => (a.categoriaId ? catPorId.get(a.categoriaId) : null)).filter((x): x is string => !!x))),
    [emAtendimento, catPorId]
  );

  const filtrados = useMemo(() => emAtendimento.filter((a) => {
    if (statusFiltro !== "TODOS" && a.corridaStatus !== statusFiltro) return false;
    if (categoriaFiltro !== "TODAS" && (a.categoriaId ? catPorId.get(a.categoriaId) : null) !== categoriaFiltro) return false;
    return true;
  }), [emAtendimento, statusFiltro, categoriaFiltro, catPorId]);

  const pag = usePaginacao(filtrados, PAGE_SIZE);

  const contaStatus = (lista: CorridaStatus[]) => emAtendimento.filter((a) => a.corridaStatus && lista.includes(a.corridaStatus)).length;
  const porStatus = ATIVOS.map((s) => ({ label: STATUS_ATENDIMENTO_LABEL[s], valor: emAtendimento.filter((a) => a.corridaStatus === s).length, cor: STATUS_ATENDIMENTO_HEX[s] }));
  const porCategoria = categoriasDisponiveis
    .map((c) => ({ label: c, valor: emAtendimento.filter((a) => categoriaDe(a) === c).length }))
    .sort((a, b) => b.valor - a.valor)
    .map((l, i) => ({ ...l, cor: corDoIndice(i) }));

  const temFiltro = statusFiltro !== "TODOS" || categoriaFiltro !== "TODAS";
  const val = (n: number) => (loading ? "—" : n.toLocaleString("pt-BR"));

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<Route size={20} />}
        title="Corridas em Atendimento"
        subtitle="Solicitações da Central atualmente em andamento."
        actions={
          <button onClick={() => void exportarAtendimentosCsv("atendimentos", { tenantId: rede.tenantId })} disabled={DEMO_ATIVO} className={`${btnSecundario} disabled:opacity-50`}>
            <Download size={15} /> Exportar
          </button>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Radio size={18} />} label="Em Atendimento" value={val(emAtendimento.length)} sub="corridas ativas agora" accent={ACCENT} />
        <StatTile icon={<Hourglass size={18} />} label="Aguardando Motorista" value={val(contaStatus(AGUARDANDO))} sub="solicitadas / acionando" accent="#F59E0B" />
        <StatTile icon={<Navigation size={18} />} label="Motorista a Caminho" value={val(contaStatus(A_CAMINHO))} sub="aceitas até o embarque" accent="#14B8A6" />
        <StatTile icon={<CarFront size={18} />} label="Em Viagem" value={val(contaStatus(["EM_ANDAMENTO"]))} sub="passageiro embarcado" accent="#A855F7" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Etapas da Corrida" description="Onde está cada corrida em andamento no ciclo de vida." accent={ACCENT} secondary="#A855F7" icon={<ListChecks size={16} />}>
          {loading ? <p className="py-6 text-center text-sm text-neutral-500">Carregando...</p> : <DistribuicaoBarras linhas={porStatus} unidade={["corrida", "corridas"]} vazio="Nenhuma corrida em andamento." />}
        </SectionCard>
        <SectionCard title="Por Categoria" description="Distribuição das corridas ativas entre as categorias de serviço." accent="#A855F7" secondary="#EC4899" icon={<Layers size={16} />}>
          {loading ? <p className="py-6 text-center text-sm text-neutral-500">Carregando...</p> : <DistribuicaoBarras linhas={porCategoria} unidade={["corrida", "corridas"]} vazio="Nenhuma corrida em andamento." />}
        </SectionCard>
      </div>

      <FilterBar columns={2} accent={ACCENT} active={temFiltro} onClear={() => { setStatusFiltro("TODOS"); setCategoriaFiltro("TODAS"); }}>
        <FilterField label="Status" icon={<ListChecks size={13} />}>
          <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)}>
            <option value="TODOS">Todos</option>
            {ATIVOS.map((s) => <option key={s} value={s}>{STATUS_ATENDIMENTO_LABEL[s]}</option>)}
          </select>
        </FilterField>
        <FilterField label="Categoria" icon={<Layers size={13} />}>
          <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)}>
            <option value="TODAS">Todas</option>
            {categoriasDisponiveis.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </FilterField>
      </FilterBar>

      <SectionCard flush title="Corridas Ativas" description={`${filtrados.length.toLocaleString("pt-BR")} corrida(s) no filtro atual`} accent={ACCENT} secondary="#14B8A6" icon={<Route size={16} />}>
        <div className={tabelaCls.wrap}>
          <table className={tabelaCls.table}>
            <thead className={tabelaCls.thead}>
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Passageiro</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Motorista</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Solicitada em</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <LinhaEstado colSpan={8} loading />
              ) : pag.itens.length === 0 ? (
                <LinhaEstado colSpan={8}>Nenhuma corrida em atendimento.</LinhaEstado>
              ) : pag.itens.map((a) => {
                const motorista = motoristaNome(a);
                return (
                  <tr key={a.id} className={tabelaCls.tr}>
                    <td className="px-4 py-2.5 align-middle"><span className="whitespace-nowrap rounded-md border border-neutral-800 bg-neutral-950/60 px-2 py-1 font-mono text-[11px] font-semibold text-neutral-300">#{a.corridaId.slice(0, 8).toUpperCase()}</span></td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <Avatar nome={a.clienteNome} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{a.clienteNome}</p>
                          <p className="flex items-center gap-1 text-[11px] text-neutral-500"><Phone size={10} /> {a.clienteTelefone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle"><CanalBadge canal={a.canal} /></td>
                    <td className="px-4 py-2.5 align-middle">
                      {motorista
                        ? <span className="flex items-center gap-2 whitespace-nowrap text-neutral-300"><Avatar nome={motorista} size={24} /> {motorista}</span>
                        : <span className="text-xs italic text-neutral-500">Aguardando aceite</span>}
                    </td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{categoriaDe(a) ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle">{a.corridaStatus ? <CorridaAtendimentoStatusBadge status={a.corridaStatus} /> : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 align-middle text-xs tabular-nums text-neutral-400">{fmtDateTime(a.criadoEm)}</td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex justify-end">
                        <IconAction title={DEMO_ATIVO ? "Indisponível em demonstração" : "Visualizar corrida"} disabled={DEMO_ATIVO} onClick={() => setVisualizandoId(a.corridaId)}><Eye size={14} /></IconAction>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="corridas" />}
      </SectionCard>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CorridasEmAtendimento;
