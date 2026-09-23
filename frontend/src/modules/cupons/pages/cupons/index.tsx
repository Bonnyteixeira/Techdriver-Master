import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import {
  ativarCupom, atualizarCupom, criarCupom, Cupom, CupomStatus, desativarCupom,
  listarCupons, removerCupom, TipoDesconto,
} from "../../../../services/cupons.service";
import { listarCidades, City } from "../../../../services/cities.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { exportarCsv, MarketingPageHeader, MarketingTopNav, SectionCard, TenantSelectField } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const STATUS_CONFIG: Record<CupomStatus, { label: string; cls: string }> = {
  ATIVO: { label: "Ativo", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  INATIVO: { label: "Inativo", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  EXPIRADO: { label: "Expirado", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

function fmtValor(valor: number, tipo: TipoDesconto) {
  return tipo === "PERCENTUAL" ? `${Number(valor).toFixed(0)}%` : `R$ ${Number(valor).toFixed(2)}`;
}
function fmtData(d: string | null) {
  return d ? new Date(d).toLocaleDateString("pt-BR") : "—";
}

const FORM_VAZIO = {
  tenantId: "", codigo: "", descricao: "", tipoDesconto: "PERCENTUAL" as TipoDesconto, valorDesconto: 0,
  valorMinimoCorrida: 0, limiteUsoTotal: "", limiteUsoPorUsuario: 1, validoDe: "", validoAte: "",
  cidadeId: "", categoriaId: "",
};

const CuponsPage: React.FC = () => {
  const rede = useRedeVisao();
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [cidades, setCidades] = useState<City[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [filtroStatus, setFiltroStatus] = useState<CupomStatus | "">("");

  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Cupom | null>(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState<Cupom | null>(null);

  // Página pedida vale só para o escopo (franquia + filtro) em que foi pedida —
  // trocar de franquia/filtro volta para a página 1 sem precisar de effect de reset.
  const escopo = `${rede.tenantId ?? ""}|${filtroStatus}`;
  const [pedido, setPedido] = useState({ escopo, pagina: 1 });
  const pagina = pedido.escopo === escopo ? pedido.pagina : 1;

  const { loading, recarregar } = useCarregamento(() => {
    return listarCupons({ tenantId: rede.tenantId, status: filtroStatus || undefined, page: pagina, limit: 20 })
      .then((res) => { setCupons(res.data); setMeta(res.meta); })
      .catch(() => setCupons([]));
  }, [rede.tenantId, filtroStatus, pagina]);

  const carregar = (page = 1) => {
    if (page === pagina) void recarregar();
    else setPedido({ escopo, pagina: page });
  };
  useEffect(() => {
    listarCidades({ tenantId: rede.tenantId }).then(setCidades).catch(() => setCidades([]));
    serviceCategoriesService.list(rede.tenantId).then(setCategorias).catch(() => setCategorias([]));
  }, [rede.tenantId]);

  const abrirNovo = () => {
    setEditando(null);
    setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" });
    setErro(null);
    setModalAberto(true);
  };

  const abrirEdicao = (c: Cupom) => {
    setEditando(c);
    setForm({
      tenantId: c.tenantId ?? "", codigo: c.codigo, descricao: c.descricao ?? "", tipoDesconto: c.tipoDesconto,
      valorDesconto: c.valorDesconto, valorMinimoCorrida: c.valorMinimoCorrida, limiteUsoTotal: c.limiteUsoTotal?.toString() ?? "",
      limiteUsoPorUsuario: c.limiteUsoPorUsuario, validoDe: c.validoDe?.slice(0, 16) ?? "", validoAte: c.validoAte?.slice(0, 16) ?? "",
      cidadeId: c.cidadeId ?? "", categoriaId: c.categoriaId ?? "",
    });
    setErro(null);
    setModalAberto(true);
  };

  const salvar = async () => {
    setErro(null);
    if (!form.codigo.trim()) { setErro("Código é obrigatório."); return; }
    if (!form.valorDesconto || form.valorDesconto <= 0) { setErro("Valor do desconto deve ser > 0."); return; }
    setSalvando(true);
    try {
      const payload = {
        tenantId: rede.isMaster ? (form.tenantId || undefined) : rede.tenantId,
        codigo: form.codigo.toUpperCase(),
        descricao: form.descricao || undefined,
        tipoDesconto: form.tipoDesconto,
        valorDesconto: Number(form.valorDesconto),
        valorMinimoCorrida: form.valorMinimoCorrida ? Number(form.valorMinimoCorrida) : 0,
        limiteUsoTotal: form.limiteUsoTotal ? Number(form.limiteUsoTotal) : undefined,
        limiteUsoPorUsuario: form.limiteUsoPorUsuario ? Number(form.limiteUsoPorUsuario) : 1,
        validoDe: form.validoDe || undefined,
        validoAte: form.validoAte || undefined,
        cidadeId: form.cidadeId || undefined,
        categoriaId: form.categoriaId || undefined,
      };
      if (editando) await atualizarCupom(editando.id, payload);
      else await criarCupom(payload);
      setModalAberto(false);
      carregar(meta.page);
    } catch (err: any) {
      setErro(err?.response?.data?.message ?? "Erro ao salvar cupom.");
    } finally {
      setSalvando(false);
    }
  };

  const toggleStatus = async (c: Cupom) => {
    if (c.status === "ATIVO") await desativarCupom(c.id).catch(() => null);
    else if (c.status === "INATIVO") await ativarCupom(c.id).catch(() => null);
    carregar(meta.page);
  };

  const excluir = async () => {
    if (!confirmarExclusao) return;
    await removerCupom(confirmarExclusao.id).catch(() => null);
    setConfirmarExclusao(null);
    carregar(meta.page);
  };

  const exportar = () => {
    const header = ["Código", "Tipo", "Valor", "Mín. Corrida", "Usos", "Validade", "Status"];
    const rows = cupons.map((c) => [c.codigo, c.tipoDesconto, fmtValor(c.valorDesconto, c.tipoDesconto), c.valorMinimoCorrida, c.totalUsado, `${fmtData(c.validoDe)} - ${fmtData(c.validoAte)}`, c.status]);
    exportarCsv("cupons", header, rows);
  };

  const cidadeNome = useMemo(() => new Map(cidades.map((c) => [c.id, c.name])), [cidades]);
  const categoriaNome = useMemo(() => new Map(categorias.map((c) => [c.id, c.name])), [categorias]);

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Cupons"
        subtitle={`${meta.total} cupom(ns) cadastrado(s).`}
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Cupom</button>
          </>
        }
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Status</label>
          <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as CupomStatus | "")} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            <option value="ATIVO">Ativo</option>
            <option value="INATIVO">Inativo</option>
            <option value="EXPIRADO">Expirado</option>
          </select>
        </div>
      </div>

      <SectionCard title="Cupons" description={`${cupons.length} registro(s) nesta página.`} helpKey="marketing_promocoes.cupons">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Código</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Valor</th>
                <th className="px-4 py-2.5">Cidade / Categoria</th>
                <th className="px-4 py-2.5">Usos</th>
                <th className="px-4 py-2.5">Validade</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : cupons.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum cupom encontrado.</td></tr>
              ) : cupons.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle">
                    <div className="font-mono font-bold text-[#3C82FF]">{c.codigo}</div>
                    {c.descricao && <div className="text-xs text-neutral-400">{c.descricao}</div>}
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.tipoDesconto === "PERCENTUAL" ? "Percentual" : "Valor Fixo"}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-emerald-400">{fmtValor(c.valorDesconto, c.tipoDesconto)}</td>
                  <td className="px-4 py-2.5 align-middle text-xs text-neutral-400">
                    {c.cidadeId ? cidadeNome.get(c.cidadeId) ?? "—" : "Todas"} / {c.categoriaId ? categoriaNome.get(c.categoriaId) ?? "—" : "Todas"}
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.totalUsado}{c.limiteUsoTotal != null ? ` / ${c.limiteUsoTotal}` : ""}</td>
                  <td className="px-4 py-2.5 align-middle text-xs text-neutral-400">{c.validoDe || c.validoAte ? <>{fmtData(c.validoDe)} → {fmtData(c.validoAte)}</> : "Sem limite"}</td>
                  <td className="px-4 py-2.5 align-middle"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CONFIG[c.status].cls}`}>{STATUS_CONFIG[c.status].label}</span></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center justify-end gap-1.5">
                      {c.status !== "EXPIRADO" && (
                        <button onClick={() => void toggleStatus(c)} title={c.status === "ATIVO" ? "Desativar" : "Ativar"} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600">
                          {c.status === "ATIVO" ? <XCircle size={14} className="text-amber-400" /> : <CheckCircle2 size={14} className="text-emerald-400" />}
                        </button>
                      )}
                      <button onClick={() => abrirEdicao(c)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={14} /></button>
                      <button onClick={() => setConfirmarExclusao(c)} title="Remover" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={14} className="text-red-400" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {meta.totalPages > 1 && (
          <div className="mt-3 flex items-center justify-between text-sm text-neutral-400">
            <span>Página {meta.page} de {meta.totalPages}</span>
            <div className="flex gap-2">
              <button disabled={meta.page <= 1} onClick={() => carregar(meta.page - 1)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 disabled:opacity-40 hover:bg-neutral-700 transition">Anterior</button>
              <button disabled={meta.page >= meta.totalPages} onClick={() => carregar(meta.page + 1)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 disabled:opacity-40 hover:bg-neutral-700 transition">Próxima</button>
            </div>
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editando ? "Editar Cupom" : "Novo Cupom"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Código</label>
              <input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value.toUpperCase() })} placeholder="Ex: PROMO10" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm uppercase text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Desconto</label>
              <select value={form.tipoDesconto} onChange={(e) => setForm({ ...form, tipoDesconto: e.target.value as TipoDesconto })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="PERCENTUAL">Percentual (%)</option>
                <option value="VALOR_FIXO">Valor Fixo (R$)</option>
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor {form.tipoDesconto === "PERCENTUAL" ? "(%)" : "(R$)"}</label>
              <input type="number" min={0} step="0.01" value={form.valorDesconto} onChange={(e) => setForm({ ...form, valorDesconto: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor Mínimo da Corrida (R$)</label>
              <input type="number" min={0} step="0.01" value={form.valorMinimoCorrida} onChange={(e) => setForm({ ...form, valorMinimoCorrida: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Quantidade Máxima de Usos</label>
              <input type="number" min={1} placeholder="Ilimitado" value={form.limiteUsoTotal} onChange={(e) => setForm({ ...form, limiteUsoTotal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Quantidade por Usuário</label>
              <input type="number" min={1} value={form.limiteUsoPorUsuario} onChange={(e) => setForm({ ...form, limiteUsoPorUsuario: +e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade Permitida</label>
              <select value={form.cidadeId} onChange={(e) => setForm({ ...form, cidadeId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Todas</option>
                {cidades.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria Permitida</label>
              <select value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                <option value="">Todas</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Válido De</label>
              <input type="datetime-local" value={form.validoDe} onChange={(e) => setForm({ ...form, validoDe: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Válido Até</label>
              <input type="datetime-local" value={form.validoAte} onChange={(e) => setForm({ ...form, validoAte: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>

          {erro && (
            <div className="flex items-center gap-2 rounded-xl border border-red-700 bg-red-900/30 px-3 py-2 text-sm text-red-300"><AlertTriangle size={16} className="shrink-0" /> {erro}</div>
          )}

          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.codigo.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Cupom"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmarExclusao} onOpenChange={(v) => { if (!v) setConfirmarExclusao(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Remover Cupom</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-300">Tem certeza que deseja remover o cupom <span className="font-mono font-bold text-white">{confirmarExclusao?.codigo}</span>? Esta ação não pode ser desfeita.</p>
          <DialogFooter>
            <button type="button" onClick={() => setConfirmarExclusao(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" onClick={() => void excluir()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition">Remover</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CuponsPage;
