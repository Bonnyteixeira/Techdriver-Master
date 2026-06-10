import React, { useEffect, useState, useCallback } from "react";
import { ArrowLeft, Search, RefreshCw, Ban, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  listarPassageiros,
  bloquearPassageiro,
  ativarPassageiro,
  type Passageiro,
  type PassageiroStatus,
} from "../../../../services/passageiros.service";

const STATUS_CONFIG: Record<PassageiroStatus, { label: string; bg: string; text: string }> = {
  ATIVO:     { label: "Ativo",     bg: "bg-emerald-900/50", text: "text-emerald-400" },
  INATIVO:   { label: "Inativo",   bg: "bg-neutral-700/50", text: "text-neutral-400" },
  BLOQUEADO: { label: "Bloqueado", bg: "bg-red-900/50",     text: "text-red-400"     },
  PENDENTE:  { label: "Pendente",  bg: "bg-amber-900/50",   text: "text-amber-400"   },
};

const ListaPassageiros: React.FC = () => {
  const navigate = useNavigate();

  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PassageiroStatus | "">("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [blockModal, setBlockModal] = useState<{ id: string; name: string } | null>(null);
  const [blockReason, setBlockReason] = useState("");

  const fetchPassageiros = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listarPassageiros({
        page,
        limit: 15,
        ...(statusFilter ? { status: statusFilter as PassageiroStatus } : {}),
      });
      setPassageiros(res.data);
      setTotal(res.meta.total);
      setTotalPages(res.meta.totalPages);
    } catch {
      setError("Não foi possível carregar os passageiros. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchPassageiros();
  }, [fetchPassageiros]);

  const handleBlock = async () => {
    if (!blockModal || !blockReason.trim()) return;
    setActionLoading(blockModal.id);
    try {
      await bloquearPassageiro(blockModal.id, blockReason.trim());
      setBlockModal(null);
      setBlockReason("");
      fetchPassageiros();
    } catch {
      // silently fail — keep modal open so user can retry
    } finally {
      setActionLoading(null);
    }
  };

  const handleActivate = async (id: string) => {
    setActionLoading(id);
    try {
      await ativarPassageiro(id);
      fetchPassageiros();
    } catch {
      // silently fail
    } finally {
      setActionLoading(null);
    }
  };

  const filteredRows = passageiros.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      (p.cpf && p.cpf.includes(q)) ||
      (p.city && p.city.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex flex-col gap-6">

      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 w-fit px-4 py-2 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 hover:text-white transition"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>

      <div>
        <h2 className="text-3xl font-bold text-white">Lista de Passageiros</h2>
        <p className="text-neutral-400 text-sm mt-1">
          {loading ? "Carregando..." : `${total} passageiro${total !== 1 ? "s" : ""} encontrado${total !== 1 ? "s" : ""}`}
        </p>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            placeholder="Buscar por nome, email, CPF ou cidade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:border-[#0055FF]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as PassageiroStatus | ""); setPage(1); }}
          className="px-3 py-2 text-sm bg-neutral-900 border border-neutral-700 rounded-xl text-neutral-300 focus:outline-none focus:border-[#0055FF]"
        >
          <option value="">Todos os status</option>
          {(Object.keys(STATUS_CONFIG) as PassageiroStatus[]).map((s) => (
            <option key={s} value={s}>{STATUS_CONFIG[s].label}</option>
          ))}
        </select>

        <button
          onClick={() => fetchPassageiros()}
          disabled={loading}
          className="px-3 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 transition disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Tabela */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-5 py-3 text-left">Passageiro</th>
              <th className="px-5 py-3 text-left">Contato</th>
              <th className="px-5 py-3 text-left">Cidade</th>
              <th className="px-5 py-3 text-center">Corridas</th>
              <th className="px-5 py-3 text-center">Avaliação</th>
              <th className="px-5 py-3 text-center">Status</th>
              <th className="px-5 py-3 text-left">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-neutral-800/50">
                  {Array.from({ length: 7 }).map((_, j) => (
                    <td key={j} className="px-5 py-3">
                      <div className="h-4 bg-neutral-800 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            )}

            {!loading && error && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-red-400">{error}</td>
              </tr>
            )}

            {!loading && !error && filteredRows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-neutral-500">
                  Nenhum passageiro encontrado.
                </td>
              </tr>
            )}

            {!loading && !error && filteredRows.map((p) => {
              const cfg = STATUS_CONFIG[p.status] ?? STATUS_CONFIG.INATIVO;
              const isActioning = actionLoading === p.id;

              return (
                <tr
                  key={p.id}
                  className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
                >
                  <td className="px-5 py-3">
                    <p className="text-white font-medium">{p.name}</p>
                    <p className="text-neutral-500 text-xs font-mono">{p.cpf ?? "—"}</p>
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-neutral-300">{p.email}</p>
                    <p className="text-neutral-500 text-xs">{p.phone ?? "—"}</p>
                  </td>
                  <td className="px-5 py-3 text-neutral-400">
                    {p.city ? `${p.city}${p.state ? ` / ${p.state}` : ""}` : "—"}
                  </td>
                  <td className="px-5 py-3 text-center text-neutral-300">
                    {p.totalRides}
                  </td>
                  <td className="px-5 py-3 text-center">
                    <span className={`font-semibold ${p.rating >= 4 ? "text-emerald-400" : p.rating >= 3 ? "text-amber-400" : "text-red-400"}`}>
                      {p.rating.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
                      {cfg.label}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex gap-2">
                      {p.status !== "ATIVO" && (
                        <button
                          onClick={() => handleActivate(p.id)}
                          disabled={isActioning}
                          className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-emerald-900/50 text-emerald-400 hover:bg-emerald-900/80 transition disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} />
                          Ativar
                        </button>
                      )}
                      {p.status !== "BLOQUEADO" && (
                        <button
                          onClick={() => setBlockModal({ id: p.id, name: p.name })}
                          disabled={isActioning}
                          className="flex items-center gap-1 text-xs px-2 py-1 rounded bg-red-900/50 text-red-400 hover:bg-red-900/80 transition disabled:opacity-50"
                        >
                          <Ban size={13} />
                          Bloquear
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-neutral-400">
          <span>Página {page} de {totalPages}</span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded bg-neutral-800 border border-neutral-700 hover:bg-neutral-700 disabled:opacity-40 transition"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded bg-neutral-800 border border-neutral-700 hover:bg-neutral-700 disabled:opacity-40 transition"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Modal bloquear */}
      {blockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-semibold text-white mb-1">Bloquear Passageiro</h3>
            <p className="text-neutral-400 text-sm mb-4">
              Informe o motivo para bloquear <span className="text-white font-medium">{blockModal.name}</span>.
            </p>
            <textarea
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Motivo do bloqueio..."
              rows={3}
              className="w-full px-3 py-2 text-sm bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:border-red-500 resize-none"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => { setBlockModal(null); setBlockReason(""); }}
                className="px-4 py-2 rounded-xl text-sm bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleBlock}
                disabled={!blockReason.trim() || actionLoading === blockModal.id}
                className="px-4 py-2 rounded-xl text-sm bg-red-600 text-white hover:bg-red-700 transition disabled:opacity-50"
              >
                Confirmar Bloqueio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ListaPassageiros;
