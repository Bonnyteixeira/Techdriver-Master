import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Search, CheckCircle, XCircle, AlertTriangle, Clock, Shield, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  listarMotoristas,
  suspenderMotorista,
  bloquearMotorista,
  aprovarMotorista,
  ativarMotorista,
  type Motorista,
  type MotoristaSatus,
} from "../../../../services/motoristas.service";

type DisplayStatus = MotoristaSatus;

const statusConfig: Record<DisplayStatus, { label: string; color: string; Icon: React.ElementType }> = {
  ATIVO:      { label: "Aprovado",   color: "text-emerald-400 bg-emerald-900/30 border-emerald-800/50", Icon: CheckCircle },
  PENDENTE:   { label: "Pendente",   color: "text-amber-400 bg-amber-900/30 border-amber-800/50",       Icon: Clock },
  EM_ANALISE: { label: "Em Análise", color: "text-blue-400 bg-blue-900/30 border-blue-800/50",           Icon: Shield },
  SUSPENSO:   { label: "Suspenso",   color: "text-orange-400 bg-orange-900/30 border-orange-800/50",     Icon: AlertTriangle },
  BLOQUEADO:  { label: "Bloqueado",  color: "text-red-400 bg-red-900/30 border-red-800/50",              Icon: XCircle },
  REJEITADO:  { label: "Rejeitado",  color: "text-neutral-400 bg-neutral-800 border-neutral-700",        Icon: XCircle },
};

const allStatus: DisplayStatus[] = ["ATIVO", "PENDENTE", "EM_ANALISE", "SUSPENSO", "BLOQUEADO", "REJEITADO"];

const precisaMotivo = (s: DisplayStatus | "") => s === "SUSPENSO" || s === "BLOQUEADO" || s === "REJEITADO";

const ListaMotoristas = () => {
  const navigate = useNavigate();

  const [dados, setDados] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);

  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<DisplayStatus | "">("");

  const [motoristaSelecionado, setMotoristaSelecionado] = useState<Motorista | null>(null);
  const [novoStatus, setNovoStatus] = useState<DisplayStatus | "">("");
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro("");
    try {
      const result = await listarMotoristas({
        status: filtroStatus || undefined,
        page,
        limit: 20,
      });
      setDados(result.data);
      setTotalPages(result.meta.totalPages);
    } catch {
      setErro("Não foi possível carregar os motoristas. Verifique a conexão com o backend.");
    } finally {
      setLoading(false);
    }
  }, [filtroStatus, page]);

  useEffect(() => { carregar(); }, [carregar]);

  const filtrados = dados.filter((m) =>
    !busca ||
    m.nome.toLowerCase().includes(busca.toLowerCase()) ||
    m.cpf.includes(busca)
  );

  const confirmarMudancaStatus = async () => {
    if (!motoristaSelecionado || !novoStatus) return;
    setSalvando(true);
    try {
      let atualizado: Motorista;
      if (novoStatus === "SUSPENSO") {
        atualizado = await suspenderMotorista(motoristaSelecionado.id, motivo);
      } else if (novoStatus === "BLOQUEADO") {
        atualizado = await bloquearMotorista(motoristaSelecionado.id, motivo);
      } else if (novoStatus === "ATIVO") {
        atualizado = await ativarMotorista(motoristaSelecionado.id);
      } else if (novoStatus === "PENDENTE" || novoStatus === "EM_ANALISE") {
        atualizado = await aprovarMotorista(motoristaSelecionado.id);
      } else {
        atualizado = await ativarMotorista(motoristaSelecionado.id);
      }
      setDados((prev) => prev.map((m) => m.id === atualizado.id ? atualizado : m));
      setMotoristaSelecionado(null);
      setNovoStatus("");
      setMotivo("");
      setConfirmando(false);
    } catch {
      setErro("Erro ao alterar o status do motorista. Tente novamente.");
      setConfirmando(false);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all"
      >
        <ArrowLeft size={22} /> Voltar
      </button>

      <div className="flex items-start justify-between mb-2">
        <div>
          <h1 className="text-3xl font-bold">Lista de Motoristas</h1>
          <p className="text-neutral-400 text-sm mt-1">
            Gerencie status de motoristas. Alterações são registradas conforme RN-010.
          </p>
        </div>
        <button
          onClick={carregar}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {/* Erro de API */}
      {erro && (
        <div className="mb-4 px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">
          {erro}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6 mt-6">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou CPF..."
            className="bg-neutral-800 border border-neutral-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 transition-colors w-64"
          />
        </div>
        <select
          value={filtroStatus}
          onChange={(e) => { setFiltroStatus(e.target.value as DisplayStatus | ""); setPage(1); }}
          className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
        >
          <option value="">Todos os status</option>
          {allStatus.map((s) => (
            <option key={s} value={s}>{statusConfig[s].label}</option>
          ))}
        </select>
        <span className="flex items-center text-xs text-neutral-500 ml-auto">
          {loading ? "Carregando..." : `${filtrados.length} motorista${filtrados.length !== 1 ? "s" : ""} encontrado${filtrados.length !== 1 ? "s" : ""}`}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">ID</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Nome</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">CPF</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Cidade</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Corridas</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Avaliação</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading && dados.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-neutral-500">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw size={14} className="animate-spin" /> Carregando motoristas...
                  </div>
                </td>
              </tr>
            ) : filtrados.map((m) => {
              const cfg = statusConfig[m.status] ?? statusConfig["REJEITADO"];
              const Icon = cfg.Icon;
              return (
                <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-neutral-500">{m.id.slice(0, 8)}…</td>
                  <td className="px-4 py-3 font-medium text-white">{m.nome}</td>
                  <td className="px-4 py-3 font-mono text-xs text-neutral-300">{m.cpf}</td>
                  <td className="px-4 py-3 text-neutral-300">{m.cidade}/{m.estado}</td>
                  <td className="px-4 py-3 text-neutral-300">{(m.totalCorridas ?? 0).toLocaleString("pt-BR")}</td>
                  <td className="px-4 py-3">
                    {m.avaliacao > 0 ? (
                      <span className="text-amber-400 font-semibold">★ {Number(m.avaliacao).toFixed(1)}</span>
                    ) : (
                      <span className="text-neutral-600">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.color}`}>
                      <Icon size={11} /> {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => { setMotoristaSelecionado(m); setNovoStatus(""); setMotivo(""); setConfirmando(false); }}
                      className="px-3 py-1.5 text-xs bg-neutral-800 text-neutral-300 border border-neutral-700 rounded-lg hover:bg-neutral-700 hover:text-white transition-all"
                    >
                      Gerenciar
                    </button>
                  </td>
                </tr>
              );
            })}
            {!loading && filtrados.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-neutral-500">
                  Nenhum motorista encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Anterior
          </button>
          <span className="text-xs text-neutral-400">Página {page} de {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Próxima
          </button>
        </div>
      )}

      {/* Gerenciar Modal */}
      {motoristaSelecionado && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold text-white mb-1">Gerenciar Motorista</h3>
            <p className="text-neutral-400 text-sm mb-4">{motoristaSelecionado.nome} — {motoristaSelecionado.cpf}</p>

            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs text-neutral-400">Status atual:</span>
              {(() => {
                const cfg = statusConfig[motoristaSelecionado.status] ?? statusConfig["REJEITADO"];
                const Icon = cfg.Icon;
                return (
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cfg.color}`}>
                    <Icon size={11} /> {cfg.label}
                  </span>
                );
              })()}
            </div>

            {!confirmando ? (
              <>
                <div className="flex flex-col gap-1.5 mb-4">
                  <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Novo Status (RN-010)</label>
                  <select
                    value={novoStatus}
                    onChange={(e) => { setNovoStatus(e.target.value as DisplayStatus); setMotivo(""); }}
                    className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                  >
                    <option value="">Selecione...</option>
                    {allStatus
                      .filter((s) => s !== motoristaSelecionado.status)
                      .map((s) => (
                        <option key={s} value={s}>{statusConfig[s].label}</option>
                      ))}
                  </select>
                </div>

                {precisaMotivo(novoStatus) && (
                  <div className="flex flex-col gap-1.5 mb-4">
                    <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">Motivo *</label>
                    <textarea
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="Descreva o motivo da alteração de status..."
                      rows={3}
                      className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 transition-colors resize-none"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmando(true)}
                    disabled={!novoStatus || (precisaMotivo(novoStatus) && !motivo.trim())}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white border border-blue-700 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    Continuar
                  </button>
                  <button
                    onClick={() => setMotoristaSelecionado(null)}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
                  >
                    Cancelar
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="bg-amber-900/20 border border-amber-800/40 rounded-xl p-4 mb-4">
                  <p className="text-amber-300 text-sm font-medium">Confirmar alteração?</p>
                  <p className="text-amber-200/70 text-xs mt-1">
                    Status de <strong>{motoristaSelecionado.nome}</strong> será alterado para{" "}
                    <strong>{statusConfig[novoStatus as DisplayStatus]?.label}</strong>.
                    {motivo && <><br />Motivo: {motivo}</>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={confirmarMudancaStatus}
                    disabled={salvando}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-600 text-white border border-amber-700 hover:bg-amber-500 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
                  >
                    {salvando && <RefreshCw size={13} className="animate-spin" />}
                    {salvando ? "Salvando..." : "Confirmar Alteração"}
                  </button>
                  <button
                    onClick={() => setConfirmando(false)}
                    disabled={salvando}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700 transition-all"
                  >
                    Voltar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ListaMotoristas;
