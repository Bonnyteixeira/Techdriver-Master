import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertOctagon, ChevronLeft, ChevronRight, Download, Eye, MoreHorizontal, Radio, Search } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { listarCorridas, Corrida, CorridaStatus } from "../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../services/passageiros.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../services/veiculos.service";
import { CorridasPageHeader, CorridasTopNav, CorridaStatusBadge, STATUS_LABEL } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import VisualizarCorridaModal from "../components/VisualizarCorridaModal";

const STATUS_FILTROS: { value: CorridaStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  ...(Object.keys(STATUS_LABEL) as CorridaStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

const PAGE_SIZE = 10;

const CorridasListagem: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();

  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState("");
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [statusFiltro, setStatusFiltro] = useState<CorridaStatus | "TODOS">("TODOS");
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const [pagina, setPagina] = useState(1);

  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([c, m, p, v]) => {
      setCorridas(c.data); setMotoristas(m.data); setPassageiros(p.data); setVeiculos(v.data);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const filtrados = useMemo(() => {
    return corridas.filter((c) => {
      const passageiro = passageiroPorId.get(c.passageiroId);
      const motorista = c.motoristaId ? motoristaPorId.get(c.motoristaId) : null;
      const texto = `${c.id} ${passageiro?.name ?? ""} ${motorista?.name ?? ""}`.toLowerCase();
      if (busca && !texto.includes(busca.toLowerCase())) return false;
      if (cidadeFiltro && !`${c.origemEndereco} ${c.destinoEndereco}`.toLowerCase().includes(cidadeFiltro.toLowerCase())) return false;
      if (categoriaFiltro !== "TODAS") {
        const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
        if (!veiculo || veiculo.categoria !== categoriaFiltro) return false;
      }
      if (statusFiltro !== "TODOS" && c.status !== statusFiltro) return false;
      if (dataInicial && new Date(c.createdAt) < new Date(dataInicial)) return false;
      if (dataFinal && new Date(c.createdAt) > new Date(`${dataFinal}T23:59:59`)) return false;
      return true;
    });
  }, [corridas, busca, cidadeFiltro, categoriaFiltro, statusFiltro, dataInicial, dataFinal, passageiroPorId, motoristaPorId, veiculoPorId]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const handleExportar = () => {
    const header = ["Código", "Data", "Passageiro", "Motorista", "Origem", "Destino", "Distância (km)", "Status"];
    const rows = filtrados.map((c) => [
      c.id.slice(0, 8).toUpperCase(),
      new Date(c.createdAt).toLocaleString("pt-BR"),
      passageiroPorId.get(c.passageiroId)?.name ?? "—",
      c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—",
      c.origemEndereco, c.destinoEndereco,
      c.distanciaKm != null ? Number(c.distanciaKm).toFixed(1) : "—",
      STATUS_LABEL[c.status],
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `corridas-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader
        title="Corridas"
        subtitle="Consulte todas as corridas realizadas na rede."
        actions={<button onClick={handleExportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CorridasTopNav />
      <RedeVisaoBar />

      {/* FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-44 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Código, Passageiro ou Motorista</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-1.5 pl-7 pr-2 text-xs text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Cidade / Endereço</label>
            <input value={cidadeFiltro} onChange={(e) => { setCidadeFiltro(e.target.value); setPagina(1); }} placeholder="Cidade" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-24 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value as typeof categoriaFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Data Inicial</label>
            <input type="date" value={dataInicial} onChange={(e) => { setDataInicial(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-400">Data Final</label>
            <input type="date" value={dataFinal} onChange={(e) => { setDataFinal(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      </div>

      {/* TABELA */}
      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Passageiro</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Destino</th>
              <th className="px-4 py-3">Distância</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-500">Carregando corridas...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida encontrada.</td></tr>
            ) : pageItems.map((c) => {
              const veiculo = c.veiculoId ? veiculoPorId.get(c.veiculoId) : null;
              return (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">{c.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(c.createdAt).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{passageiroPorId.get(c.passageiroId)?.name ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{veiculo ? CATEGORIA_LABEL[veiculo.categoria] : "—"}</td>
                  <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={c.origemEndereco}>{c.origemEndereco}</td>
                  <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={c.destinoEndereco}>{c.destinoEndereco}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.distanciaKm != null ? `${Number(c.distanciaKm).toFixed(1)} km` : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><CorridaStatusBadge status={c.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                        <MoreHorizontal size={16} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => setVisualizandoId(c.id)}><Eye size={16} /> Visualizar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/corridas-tempo-real/ao-vivo")}><Radio size={16} /> Abrir Monitoramento</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/corridas-tempo-real/ocorrencias")}><AlertOctagon size={16} /> Ver Ocorrências</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} corridas</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CorridasListagem;
