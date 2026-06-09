import React, { useEffect, useState, useCallback } from "react";
import {
  Tag, Plus, RefreshCw, Search, CheckCircle2, XCircle, Trash2, AlertTriangle,
} from "lucide-react";
import {
  Cupom, CupomStatus, TipoDesconto, CreateCupomPayload,
  listarCupons, criarCupom, ativarCupom, desativarCupom, removerCupom,
} from "../../../services/cupons.service";

/* ─── helpers ─────────────────────────────────────────── */
const STATUS_CONFIG: Record<CupomStatus, { label: string; cls: string }> = {
  ATIVO:    { label: "Ativo",    cls: "bg-emerald-900/40 text-emerald-300 border border-emerald-700" },
  INATIVO:  { label: "Inativo",  cls: "bg-yellow-900/40  text-yellow-300  border border-yellow-700"  },
  EXPIRADO: { label: "Expirado", cls: "bg-red-900/40     text-red-300     border border-red-700"     },
};

const TIPO_LABEL: Record<TipoDesconto, string> = {
  PERCENTUAL: "Percentual (%)",
  VALOR_FIXO: "Valor Fixo (R$)",
};

function fmt(valor: number, tipo: TipoDesconto) {
  return tipo === "PERCENTUAL"
    ? `${Number(valor).toFixed(0)}%`
    : `R$ ${Number(valor).toFixed(2)}`;
}

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR");
}

/* ─── empty form ──────────────────────────────────────── */
const EMPTY: CreateCupomPayload = {
  codigo: "",
  descricao: "",
  tipoDesconto: "PERCENTUAL",
  valorDesconto: 0,
  valorMinimoCorrida: 0,
  limiteUsoTotal: undefined,
  limiteUsoPorUsuario: 1,
  validoDe: "",
  validoAte: "",
};

/* ─── component ───────────────────────────────────────── */
const CuponsPage: React.FC = () => {
  const [cupons, setCupons]     = useState<Cupom[]>([]);
  const [meta, setMeta]         = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState("");
  const [filtroStatus, setFiltroStatus] = useState<CupomStatus | "">("");

  const [showModal, setShowModal]   = useState(false);
  const [form, setForm]             = useState<CreateCupomPayload>(EMPTY);
  const [saving, setSaving]         = useState(false);
  const [formError, setFormError]   = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Cupom | null>(null);
  const [deleting, setDeleting]           = useState(false);

  /* ── fetch ── */
  const carregar = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const res = await listarCupons({
        status: filtroStatus || undefined,
        page,
        limit: 20,
      });
      setCupons(res.data);
      setMeta(res.meta);
    } catch {
      setCupons([]);
    } finally {
      setLoading(false);
    }
  }, [filtroStatus]);

  useEffect(() => { carregar(1); }, [carregar]);

  /* ── client-side search ── */
  const filtered = cupons.filter(c =>
    c.codigo.toLowerCase().includes(search.toLowerCase()) ||
    (c.descricao ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  /* ── toggle ativar/desativar ── */
  const toggleStatus = async (cupom: Cupom) => {
    try {
      if (cupom.status === "ATIVO") {
        const updated = await desativarCupom(cupom.id);
        setCupons(prev => prev.map(c => c.id === updated.id ? updated : c));
      } else if (cupom.status === "INATIVO") {
        const updated = await ativarCupom(cupom.id);
        setCupons(prev => prev.map(c => c.id === updated.id ? updated : c));
      }
    } catch { /* silently ignore */ }
  };

  /* ── criar ── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.codigo.trim()) { setFormError("Código é obrigatório."); return; }
    if (!form.valorDesconto || form.valorDesconto <= 0) { setFormError("Valor do desconto deve ser > 0."); return; }
    setSaving(true);
    try {
      const payload: CreateCupomPayload = {
        ...form,
        valorDesconto: Number(form.valorDesconto),
        valorMinimoCorrida: form.valorMinimoCorrida ? Number(form.valorMinimoCorrida) : 0,
        limiteUsoTotal: form.limiteUsoTotal ? Number(form.limiteUsoTotal) : undefined,
        limiteUsoPorUsuario: form.limiteUsoPorUsuario ? Number(form.limiteUsoPorUsuario) : 1,
        validoDe: form.validoDe || undefined,
        validoAte: form.validoAte || undefined,
        descricao: form.descricao || undefined,
      };
      await criarCupom(payload);
      setShowModal(false);
      setForm(EMPTY);
      carregar(1);
    } catch (err: any) {
      setFormError(err?.response?.data?.message ?? "Erro ao criar cupom.");
    } finally {
      setSaving(false);
    }
  };

  /* ── deletar ── */
  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await removerCupom(confirmDelete.id);
      setConfirmDelete(null);
      carregar(meta.page);
    } catch { /* silently ignore */ }
    finally { setDeleting(false); }
  };

  /* ─── render ─────────────────────────────────────────── */
  return (
    <div className="p-6 space-y-6 bg-neutral-900 min-h-screen text-neutral-100">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Tag className="w-7 h-7 text-[#0055FF]" />
          <div>
            <h1 className="text-2xl font-bold">Cupons & Promoções</h1>
            <p className="text-sm text-neutral-400">{meta.total} cupom(ns) cadastrado(s)</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => carregar(meta.page)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-sm transition"
          >
            <RefreshCw className="w-4 h-4" /> Atualizar
          </button>
          <button
            onClick={() => { setShowModal(true); setForm(EMPTY); setFormError(null); }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0055FF] hover:bg-[#1A6BFF] text-white text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" /> Novo Cupom
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <input
            className="w-full bg-neutral-800 border border-neutral-600 rounded-xl pl-9 pr-4 py-2 text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[#0055FF]"
            placeholder="Buscar por código ou descrição..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="bg-neutral-800 border border-neutral-600 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
          value={filtroStatus}
          onChange={e => setFiltroStatus(e.target.value as CupomStatus | "")}
        >
          <option value="">Todos os status</option>
          <option value="ATIVO">Ativo</option>
          <option value="INATIVO">Inativo</option>
          <option value="EXPIRADO">Expirado</option>
        </select>
      </div>

      {/* Tabela */}
      <div className="bg-neutral-800 rounded-2xl border border-neutral-700 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-700 text-neutral-400 text-left">
              <th className="px-4 py-3 font-medium">Código</th>
              <th className="px-4 py-3 font-medium">Tipo</th>
              <th className="px-4 py-3 font-medium">Desconto</th>
              <th className="px-4 py-3 font-medium">Mín. Corrida</th>
              <th className="px-4 py-3 font-medium">Usos</th>
              <th className="px-4 py-3 font-medium">Validade</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-neutral-700 animate-pulse">
                  {Array.from({ length: 8 }).map((__, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-4 bg-neutral-700 rounded w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-neutral-500">
                  Nenhum cupom encontrado.
                </td>
              </tr>
            ) : (
              filtered.map(c => {
                const st = STATUS_CONFIG[c.status];
                return (
                  <tr key={c.id} className="border-b border-neutral-700 hover:bg-neutral-750 transition">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-[#0055FF]">{c.codigo}</div>
                      {c.descricao && <div className="text-xs text-neutral-400 mt-0.5">{c.descricao}</div>}
                    </td>
                    <td className="px-4 py-3 text-neutral-300">{TIPO_LABEL[c.tipoDesconto]}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-400">{fmt(c.valorDesconto, c.tipoDesconto)}</td>
                    <td className="px-4 py-3 text-neutral-300">
                      {Number(c.valorMinimoCorrida) > 0 ? `R$ ${Number(c.valorMinimoCorrida).toFixed(2)}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-neutral-300">
                      {c.totalUsado}{c.limiteUsoTotal != null ? ` / ${c.limiteUsoTotal}` : ""}
                    </td>
                    <td className="px-4 py-3 text-neutral-300 text-xs">
                      {c.validoDe || c.validoAte
                        ? <>{fmtDate(c.validoDe)} → {fmtDate(c.validoAte)}</>
                        : "Sem limite"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {c.status !== "EXPIRADO" && (
                          <button
                            onClick={() => toggleStatus(c)}
                            title={c.status === "ATIVO" ? "Desativar" : "Ativar"}
                            className="p-1.5 rounded-lg hover:bg-neutral-600 transition"
                          >
                            {c.status === "ATIVO"
                              ? <XCircle className="w-4 h-4 text-yellow-400" />
                              : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                          </button>
                        )}
                        <button
                          onClick={() => setConfirmDelete(c)}
                          title="Remover"
                          className="p-1.5 rounded-lg hover:bg-neutral-600 transition"
                        >
                          <Trash2 className="w-4 h-4 text-red-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-neutral-400">
          <span>Página {meta.page} de {meta.totalPages}</span>
          <div className="flex gap-2">
            <button
              disabled={meta.page <= 1}
              onClick={() => carregar(meta.page - 1)}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-600 disabled:opacity-40 hover:bg-neutral-700 transition"
            >Anterior</button>
            <button
              disabled={meta.page >= meta.totalPages}
              onClick={() => carregar(meta.page + 1)}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-600 disabled:opacity-40 hover:bg-neutral-700 transition"
            >Próxima</button>
          </div>
        </div>
      )}

      {/* ── Modal Novo Cupom ─────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-800 rounded-2xl border border-neutral-600 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-700">
              <h2 className="text-lg font-bold">Novo Cupom</h2>
              <button onClick={() => setShowModal(false)} className="text-neutral-400 hover:text-white transition text-xl">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Código */}
                <div className="col-span-2">
                  <label className="block text-xs text-neutral-400 mb-1">Código *</label>
                  <input
                    required
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm uppercase placeholder:normal-case focus:outline-none focus:border-[#0055FF]"
                    placeholder="Ex: PROMO10"
                    value={form.codigo}
                    onChange={e => setForm(f => ({ ...f, codigo: e.target.value.toUpperCase() }))}
                  />
                </div>

                {/* Descrição */}
                <div className="col-span-2">
                  <label className="block text-xs text-neutral-400 mb-1">Descrição</label>
                  <input
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    placeholder="Ex: Desconto de boas-vindas"
                    value={form.descricao ?? ""}
                    onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                  />
                </div>

                {/* Tipo desconto */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Tipo de Desconto *</label>
                  <select
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    value={form.tipoDesconto}
                    onChange={e => setForm(f => ({ ...f, tipoDesconto: e.target.value as TipoDesconto }))}
                  >
                    <option value="PERCENTUAL">Percentual (%)</option>
                    <option value="VALOR_FIXO">Valor Fixo (R$)</option>
                  </select>
                </div>

                {/* Valor */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">
                    Valor {form.tipoDesconto === "PERCENTUAL" ? "(%)" : "(R$)"} *
                  </label>
                  <input
                    type="number" min={0} step="0.01" required
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    value={form.valorDesconto}
                    onChange={e => setForm(f => ({ ...f, valorDesconto: +e.target.value }))}
                  />
                </div>

                {/* Mín. corrida */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Valor Mín. Corrida (R$)</label>
                  <input
                    type="number" min={0} step="0.01"
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    value={form.valorMinimoCorrida ?? 0}
                    onChange={e => setForm(f => ({ ...f, valorMinimoCorrida: +e.target.value }))}
                  />
                </div>

                {/* Limite total */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Limite Total de Usos</label>
                  <input
                    type="number" min={1}
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    placeholder="Ilimitado"
                    value={form.limiteUsoTotal ?? ""}
                    onChange={e => setForm(f => ({ ...f, limiteUsoTotal: e.target.value ? +e.target.value : undefined }))}
                  />
                </div>

                {/* Válido de */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Válido De</label>
                  <input
                    type="datetime-local"
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    value={form.validoDe ?? ""}
                    onChange={e => setForm(f => ({ ...f, validoDe: e.target.value }))}
                  />
                </div>

                {/* Válido até */}
                <div>
                  <label className="block text-xs text-neutral-400 mb-1">Válido Até</label>
                  <input
                    type="datetime-local"
                    className="w-full bg-neutral-700 border border-neutral-600 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-[#0055FF]"
                    value={form.validoAte ?? ""}
                    onChange={e => setForm(f => ({ ...f, validoAte: e.target.value }))}
                  />
                </div>
              </div>

              {formError && (
                <div className="flex items-center gap-2 text-sm text-red-400 bg-red-900/30 border border-red-700 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {formError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-neutral-700 hover:bg-neutral-600 text-sm transition"
                >Cancelar</button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#0055FF] hover:bg-[#1A6BFF] text-white text-sm font-semibold transition disabled:opacity-60"
                >
                  {saving ? "Salvando..." : "Criar Cupom"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Confirmar Exclusão ─────────────────────── */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-neutral-800 rounded-2xl border border-red-700 w-full max-w-sm mx-4 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6" />
              <h2 className="text-lg font-bold">Remover Cupom</h2>
            </div>
            <p className="text-sm text-neutral-300">
              Tem certeza que deseja remover o cupom{" "}
              <span className="font-mono font-bold text-white">{confirmDelete.codigo}</span>?
              Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl bg-neutral-700 hover:bg-neutral-600 text-sm transition"
              >Cancelar</button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition disabled:opacity-60"
              >
                {deleting ? "Removendo..." : "Remover"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CuponsPage;
