import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit3, MoreHorizontal, Plus, Search, ToggleLeft, ToggleRight, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { cercasGeograficasService, CercaGeografica, CategoriaUrbana } from "../../../services/cercas-geograficas.service";
import { useAuth } from "../../../contexts/AuthContext";
import { CiuPageHeader, CiuTopNav, EmptyState } from "./shared";
import { PanelCard, TableCard } from "../../../components/ui/panel";

export interface UrbanZoneListProps {
  categoriaUrbana: CategoriaUrbana;
  titulo: string;
  subtitulo: string;
  basePath: string;
}

const TIPO_AREA_LABEL: Record<string, string> = {
  PREMIUM: "Premium",
  RESTRITA: "Restrita",
  EMBARQUE: "Embarque",
  ALTA_DEMANDA: "Alta Demanda",
  CORPORATIVA: "Corporativa",
};

const UrbanZoneList: React.FC<UrbanZoneListProps> = ({ categoriaUrbana, titulo, subtitulo, basePath }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [zonas, setZonas] = useState<CercaGeografica[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState(false);

  const load = async () => {
    setLoading(true);
    const list = await cercasGeograficasService.list(tenantId, categoriaUrbana).catch(() => []);
    setZonas(list);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, categoriaUrbana]);

  const filtradas = useMemo(
    () => zonas.filter((z) => `${z.nome} ${z.cidadeNome}`.toLowerCase().includes(search.toLowerCase())),
    [zonas, search]
  );

  const handleToggleActive = async (id: string) => {
    setProcessing(true);
    const updated = await cercasGeograficasService.toggleActive(id).catch(() => null);
    if (updated) setZonas((prev) => prev.map((z) => (z.id === id ? updated : z)));
    setProcessing(false);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(`Deseja confirmar a exclusão desta ${categoriaUrbana === "ZONA_URBANA" ? "zona" : "área"}?`)) return;
    setProcessing(true);
    await cercasGeograficasService.remove(id).catch(() => null);
    setZonas((prev) => prev.filter((z) => z.id !== id));
    setProcessing(false);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader
        title={titulo}
        subtitle={subtitulo}
        actions={
          <button onClick={() => navigate(`${basePath}/novo`)} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Plus size={16} /> {categoriaUrbana === "ZONA_URBANA" ? "Nova Zona" : "Nova Área"}
          </button>
        }
      />
      <CiuTopNav />

      <PanelCard accent>
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou cidade"
            className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 pl-11 pr-4 text-sm text-white outline-none transition focus:border-[#0055FF] focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </PanelCard>

      {loading ? (
        <p className="text-sm text-neutral-500">Carregando...</p>
      ) : filtradas.length === 0 ? (
        <EmptyState>Nenhum registro encontrado. Clique em "{categoriaUrbana === "ZONA_URBANA" ? "Nova Zona" : "Nova Área"}" para cadastrar o primeiro.</EmptyState>
      ) : (
        <TableCard>
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Cidade</th>
                {categoriaUrbana === "AREA_OPERACIONAL" && <th className="px-4 py-3">Tipo</th>}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((zona) => (
                <tr key={zona.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: zona.cor }} />
                      <span className="font-semibold text-white">{zona.nome}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{zona.cidadeNome}</td>
                  {categoriaUrbana === "AREA_OPERACIONAL" && (
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{zona.tipoAreaOperacional ? TIPO_AREA_LABEL[zona.tipoAreaOperacional] : "—"}</td>
                  )}
                  <td className="px-4 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${zona.status === "Ativa" ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                      {zona.status === "Ativa" ? "Ativa" : "Inativa"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-middle">
                    <DropdownMenu>
                      <DropdownMenuTrigger disabled={processing} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                        <MoreHorizontal size={16} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => navigate(`${basePath}/${zona.id}/editar`)}>
                          <Edit3 size={16} /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => void handleToggleActive(zona.id)}>
                          {zona.status === "Ativa" ? <ToggleLeft size={16} /> : <ToggleRight size={16} />} {zona.status === "Ativa" ? "Desativar" : "Ativar"}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-rose-400" onClick={() => void handleDelete(zona.id)}>
                          <Trash2 size={16} /> Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
    </div>
  );
};

export default UrbanZoneList;
