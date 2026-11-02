import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search, MoreHorizontal, Edit3, Copy, Archive, Power, PowerOff, Trash2, Download } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../../components/ui/dropdown-menu";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useToast } from "../../../../components/ui/toast";
import { ServicosPageHeader, ServicosTopNav, StatusBadge, ServicoIcon, FranquiaGuard, exportarCsv } from "../../components/shared";
import {
  servicosPersonalizadosService, categoriasServicoService, LABEL_PRECO, mensagemErroServicos,
  Servico, CategoriaServico, ServicoStatus,
} from "../../../../services/servicos-personalizados-mock.service";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const STATUS_FILTROS: { value: ServicoStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "ATIVO", label: "Ativos" },
  { value: "INATIVO", label: "Inativos" },
  { value: "ARQUIVADO", label: "Arquivados" },
];

function precoResumo(s: Servico): string {
  const { tipo, valor } = s.precificacao;
  if (tipo === "PERCENTUAL") return `${valor}%`;
  if (tipo === "DINAMICA") return "Dinâmica";
  if (tipo === "FAIXA") return "Por faixa";
  if (tipo === "KM") return `${fmtBRL(valor)}/km`;
  if (tipo === "MINUTO") return `${fmtBRL(valor)}/min`;
  return fmtBRL(valor);
}

const ServicosLista: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { toast } = useToast();

  const [servicos, setServicos] = useState<Servico[]>([]);
  const [categorias, setCategorias] = useState<CategoriaServico[]>([]);
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<ServicoStatus | "TODOS">("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState<string>("TODAS");

  const { loading, recarregar: load } = useCarregamento(() => {
    return Promise.all([
      servicosPersonalizadosService.list(rede.tenantId),
      categoriasServicoService.list(rede.tenantId),
    ]).then(([s, c]) => { setServicos(s); setCategorias(c); });
  }, [rede.tenantId]);

  const catNome = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? "—";

  const filtrados = useMemo(() => servicos.filter((s) => {
    if (busca && !`${s.nome} ${s.codigo} ${s.nomeInterno}`.toLowerCase().includes(busca.toLowerCase())) return false;
    if (statusFiltro !== "TODOS" && s.status !== statusFiltro) return false;
    if (categoriaFiltro !== "TODAS" && s.categoriaId !== categoriaFiltro) return false;
    return true;
  }), [servicos, busca, statusFiltro, categoriaFiltro]);

  const podeCriar = !(rede.isMaster && !rede.tenantId);

  const acao = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast({ variant: "success", title: ok }); load(); }
    catch (error) { toast({ variant: "destructive", title: "Ação não concluída", description: mensagemErroServicos(error, "Tente novamente.") }); }
  };

  const handleExcluir = (s: Servico) => {
    if (!window.confirm(`Excluir o serviço "${s.nome}"? Esta ação não pode ser desfeita.`)) return;
    void acao(() => servicosPersonalizadosService.remove(s.id, user?.name), "Serviço excluído");
  };

  const exportar = () => {
    exportarCsv("servicos-personalizados", ["Nome", "Categoria", "Preço", "Status", "Utilização", "Receita"],
      filtrados.map((s) => [s.nome, catNome(s.categoriaId), precoResumo(s), s.status, s.utilizacao, s.receita]));
    toast({ variant: "success", title: "Exportação concluída", description: `${filtrados.length} serviços exportados.` });
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader
        title="Serviços"
        subtitle="Crie, configure e monetize os serviços adicionais da sua franquia."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            {podeCriar && (
              <button onClick={() => navigate("/servicos-personalizados/servicos/novo")} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Serviço</button>
            )}
          </>
        }
      />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        {/* Filtros */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-full space-y-1.5 sm:w-64">
              <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Nome ou Código</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar serviço..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-1.5 pl-8 pr-3 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="w-full space-y-1.5 sm:w-48">
              <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="TODAS">Todas</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div className="w-full space-y-1.5 sm:w-40">
              <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
              <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500">
                {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Tabela */}
        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Serviço</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Preço</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Utilização</th>
                <th className="px-4 py-3">Receita</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando serviços...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum serviço encontrado. Crie o primeiro em “Novo Serviço” ou use um Template.</td></tr>
              ) : filtrados.map((s) => (
                <tr key={s.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${s.cor}22`, color: s.cor }}><ServicoIcon name={s.icone} size={18} /></span>
                      <div>
                        <p className="font-semibold text-white">{s.nome}</p>
                        <p className="text-xs text-neutral-500">{LABEL_PRECO[s.precificacao.tipo]} · {s.codigo || "—"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{catNome(s.categoriaId)}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{precoResumo(s)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{s.utilizacao} corridas</td>
                  <td className="px-4 py-2.5 align-middle text-emerald-300">{fmtBRL(s.receita)}</td>
                  <td className="px-4 py-2.5 align-middle text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><MoreHorizontal size={16} /></DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => navigate(`/servicos-personalizados/servicos/${s.id}`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => void acao(() => servicosPersonalizadosService.duplicate(s.id, user?.name), "Serviço duplicado")}><Copy size={16} /> Duplicar</DropdownMenuItem>
                        {s.status !== "ATIVO"
                          ? <DropdownMenuItem onClick={() => void acao(() => servicosPersonalizadosService.setStatus(s.id, "ATIVO", user?.name), "Serviço ativado")}><Power size={16} /> Ativar</DropdownMenuItem>
                          : <DropdownMenuItem onClick={() => void acao(() => servicosPersonalizadosService.setStatus(s.id, "INATIVO", user?.name), "Serviço desativado")}><PowerOff size={16} /> Desativar</DropdownMenuItem>}
                        <DropdownMenuItem onClick={() => void acao(() => servicosPersonalizadosService.setStatus(s.id, "ARQUIVADO", user?.name), "Serviço arquivado")}><Archive size={16} /> Arquivar</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-rose-400" onClick={() => handleExcluir(s)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && filtrados.length > 0 && (
            <div className="border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">{filtrados.length} serviço(s)</div>
          )}
        </div>
      </FranquiaGuard>
    </div>
  );
};

export default ServicosLista;
