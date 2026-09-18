import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Copy, Edit3, Eye, Hexagon, MoreHorizontal, Plus, Search, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { cercasGeograficasService, CercaGeografica } from "../../../services/cercas-geograficas.service";
import { useAuth } from "../../../contexts/AuthContext";
import { PanelCard, TableCard } from "../../../components/ui/panel";

const ACCENT = "#3C82FF";

const FILTROS = ["Todos", "Cidade Inteira", "Personalizadas", "Ativas", "Inativas"] as const;
type Filtro = typeof FILTROS[number];

const CercasListagem: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [cercas, setCercas] = useState<CercaGeografica[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("Todos");
  const [processing, setProcessing] = useState(false);

  const load = async () => {
    setLoading(true);
    const list = await cercasGeograficasService.list(tenantId).catch(() => []);
    setCercas(list);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [tenantId]);

  const filtradas = useMemo(() => {
    return cercas.filter((cerca) => {
      const normalized = `${cerca.nome} ${cerca.cidadeNome}`.toLowerCase();
      const matchesText = normalized.includes(search.toLowerCase());
      const matchesFiltro =
        filtro === "Todos" ||
        (filtro === "Cidade Inteira" && cerca.tipoCobertura === "CIDADE_INTEIRA") ||
        (filtro === "Personalizadas" && cerca.tipoCobertura === "PERSONALIZADA") ||
        (filtro === "Ativas" && cerca.status === "Ativa") ||
        (filtro === "Inativas" && cerca.status === "Inativa");
      return matchesText && matchesFiltro;
    });
  }, [cercas, search, filtro]);

  const handleDuplicate = async (id: string) => {
    setProcessing(true);
    const copia = await cercasGeograficasService.duplicate(id).catch(() => null);
    if (copia) setCercas((prev) => [copia, ...prev]);
    setProcessing(false);
  };

  const handleToggleActive = async (id: string) => {
    setProcessing(true);
    const updated = await cercasGeograficasService.toggleActive(id).catch(() => null);
    if (updated) setCercas((prev) => prev.map((c) => (c.id === id ? updated : c)));
    setProcessing(false);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Deseja confirmar a exclusão desta cerca geográfica?")) return;
    setProcessing(true);
    await cercasGeograficasService.remove(id).catch(() => null);
    setCercas((prev) => prev.filter((c) => c.id !== id));
    setProcessing(false);
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <button onClick={() => navigate("/cercas-geograficas")} className="flex items-center gap-2 text-sm text-neutral-300 transition-all hover:text-white">
        <ArrowLeft size={18} /> Voltar ao Dashboard
      </button>

      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex max-w-2xl items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}>
            <Hexagon size={20} />
          </span>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold">Cercas Geográficas</h1>
            <p className="text-sm text-neutral-400">Gerencie as áreas operacionais da plataforma.</p>
          </div>
        </div>
        <button
          onClick={() => navigate("/cercas-geograficas/novo")}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"
        >
          <Plus size={16} /> Nova Cerca
        </button>
      </div>

      <div className="space-y-4">
        <PanelCard accent>
          <div className="flex flex-col gap-3">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome da cerca ou cidade"
                className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-[#0055FF] focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-nowrap gap-1.5 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1" style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}0f` }}>
              {FILTROS.map((item) => {
                const on = filtro === item;
                return (
                  <button
                    key={item}
                    onClick={() => setFiltro(item)}
                    aria-pressed={on}
                    className="group relative shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition-all duration-200"
                    style={
                      on
                        ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: `0 0 16px ${ACCENT}66, inset 0 1px 0 #ffffff33` }
                        : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
                    }
                  >
                    {!on && <span className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-200 group-hover:opacity-100" style={{ boxShadow: `inset 0 0 0 1px ${ACCENT}66, 0 0 12px ${ACCENT}33` }} />}
                    <span className="relative">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </PanelCard>

        <TableCard>
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Cidade</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Cobertura</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando cercas geográficas...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma cerca geográfica encontrada.</td></tr>
              ) : (
                filtradas.map((cerca) => (
                  <tr key={cerca.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: cerca.cor }} />
                        <span className="font-semibold text-white">{cerca.nome}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{cerca.cidadeNome}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{cerca.tipoCobertura === "CIDADE_INTEIRA" ? "Cidade Inteira" : "Personalizada"}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{cerca.tipoCobertura === "CIDADE_INTEIRA" ? "Município" : cerca.tipoDesenho === "POLIGONO" ? "Polígono" : "Círculo"}</td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${cerca.status === "Ativa" ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                        {cerca.status === "Ativa" ? "Ativa" : "Inativa"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <DropdownMenu>
                        <DropdownMenuTrigger disabled={processing} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                          <MoreHorizontal size={16} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={8}>
                          <DropdownMenuItem onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}>
                            <Eye size={16} /> Visualizar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => navigate(`/cercas-geograficas/${cerca.id}/editar`)}>
                            <Edit3 size={16} /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => void handleDuplicate(cerca.id)}>
                            <Copy size={16} /> Duplicar
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => void handleToggleActive(cerca.id)}>
                            {cerca.status === "Ativa" ? <ToggleLeft size={16} /> : <ToggleRight size={16} />} {cerca.status === "Ativa" ? "Desativar" : "Ativar"}
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-rose-400" onClick={() => void handleDelete(cerca.id)}>
                            <Trash2 size={16} /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableCard>
      </div>
    </div>
  );
};

export default CercasListagem;
