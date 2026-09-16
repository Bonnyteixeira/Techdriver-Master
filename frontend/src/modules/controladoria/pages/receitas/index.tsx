import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Download, Landmark, Receipt, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { CategoriaSelect } from "../../../../components/ui/categoria-select";
import {
  receitasManuaisService, ReceitaManual, CATEGORIAS_RECEITA_MANUAL, CategoriaReceitaManual,
  centrosCustoService, CentroCusto,
} from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, StatTile, AutomaticaBadge, ManualBadge, exportarCsv } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";

interface FormReceita { descricao: string; categoria: CategoriaReceitaManual; centroCustoId: string; valor: string; data: string; observacao: string; }
const FORM_VAZIO: FormReceita = { descricao: "", categoria: "Outras Receitas", centroCustoId: "", valor: "", data: new Date().toISOString().slice(0, 10), observacao: "" };

const Receitas: React.FC = () => {
  const rede = useRedeVisao();
  const { receitas: automaticas, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [manuais, setManuais] = useState<ReceitaManual[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormReceita>(FORM_VAZIO);
  const [filtroOrigem, setFiltroOrigem] = useState<"TODAS" | "AUTOMATICA" | "MANUAL">("TODAS");

  const carregar = () => {
    setLoading(true);
    Promise.all([receitasManuaisService.list(rede.tenantId), centrosCustoService.list(rede.tenantId)])
      .then(([r, c]) => { setManuais(r); setCentros(c); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.id, c.nome])), [centros]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (r: ReceitaManual) => { setForm({ descricao: r.descricao, categoria: r.categoria, centroCustoId: r.centroCustoId ?? "", valor: String(r.valor), data: r.data.slice(0, 10), observacao: r.observacao ?? "" }); setEditandoId(r.id); setModalAberto(true); };

  const salvar = async () => {
    const valor = Number(form.valor);
    if (!form.descricao.trim() || !valor) return;
    const payload = { descricao: form.descricao.trim(), categoria: form.categoria, centroCustoId: form.centroCustoId || null, valor, data: form.data, observacao: form.observacao.trim() || undefined };
    if (editandoId) await receitasManuaisService.update(editandoId, payload);
    else await receitasManuaisService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalAberto(false);
    carregar();
  };

  const remover = async (r: ReceitaManual) => {
    if (!window.confirm(`Excluir a receita "${r.descricao}"?`)) return;
    await receitasManuaisService.remove(r.id);
    carregar();
  };

  const linhasUnificadas = useMemo(() => {
    const auto = automaticas.map((a) => ({ tipo: "AUTOMATICA" as const, id: a.id, descricao: a.descricao, categoria: a.categoria, centro: "—", valor: a.valor, data: a.data, origem: a.origem, raw: null as ReceitaManual | null }));
    const man = manuais.map((m) => ({ tipo: "MANUAL" as const, id: m.id, descricao: m.descricao, categoria: m.categoria, centro: (m.centroCustoId && nomeCentro.get(m.centroCustoId)) ?? "—", valor: m.valor, data: m.data, origem: "Manual", raw: m }));
    const todas = [...auto, ...man];
    const filtradas = filtroOrigem === "TODAS" ? todas : todas.filter((l) => l.tipo === filtroOrigem);
    return filtradas.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  }, [automaticas, manuais, nomeCentro, filtroOrigem]);

  const exportar = () => {
    const header = ["Descrição", "Categoria", "Centro de Custo", "Valor", "Data", "Origem", "Status"];
    const rows = linhasUnificadas.map((l) => [l.descricao, l.categoria, l.centro, l.valor, fmtDate(l.data), l.origem, l.tipo === "AUTOMATICA" ? "Confirmada" : "Manual"]);
    exportarCsv("receitas-controladoria", header, rows);
  };

  const carregando = loading || loadingAuto;

  const totalAutomaticas = automaticas.reduce((s, a) => s + a.valor, 0);
  const totalManuais = manuais.reduce((s, m) => s + m.valor, 0);

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader
        title="Receitas"
        subtitle="Receitas automáticas (Financeiro, Pagamentos, Motoristas, Franquias, Corridas) e manuais."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Receita</button>
          </>
        }
      />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
        <StatTile icon={<Landmark size={18} />} label="Receitas Automáticas" value={carregando ? "—" : fmtBRL(totalAutomaticas)} accent="#3C82FF" />
        <StatTile icon={<Receipt size={18} />} label="Receitas Manuais" value={carregando ? "—" : fmtBRL(totalManuais)} accent="#A855F7" />
        <StatTile icon={<Wallet size={18} />} label="Total Geral" value={carregando ? "—" : fmtBRL(totalAutomaticas + totalManuais)} accent="#22C55E" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["TODAS", "AUTOMATICA", "MANUAL"] as const).map((f) => (
          <button key={f} onClick={() => setFiltroOrigem(f)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroOrigem === f ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>
            {f === "TODAS" ? "Todas" : f === "AUTOMATICA" ? "Automáticas" : "Manuais"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Descrição</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Centro de Custo</th>
              <th className="px-4 py-3">Valor</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {carregando ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : linhasUnificadas.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma receita encontrada.</td></tr>
            ) : linhasUnificadas.map((l) => (
              <tr key={l.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{l.descricao}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{l.categoria}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{l.centro}</td>
                <td className="px-4 py-2.5 align-middle text-emerald-400">{fmtBRL(l.valor)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(l.data)}</td>
                <td className="px-4 py-2.5 align-middle">{l.tipo === "AUTOMATICA" ? <AutomaticaBadge /> : <ManualBadge />}</td>
                <td className="px-4 py-2.5 align-middle">
                  {l.raw && (
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirEdicao(l.raw!)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                      <button onClick={() => void remover(l.raw!)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editandoId ? "Editar Receita" : "Nova Receita"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição *</label>
              <input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria *</label>
                <CategoriaSelect value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} opcoes={CATEGORIAS_RECEITA_MANUAL} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Centro de Custo *</label>
                <select value={form.centroCustoId} onChange={(e) => setForm({ ...form, centroCustoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {centros.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor *</label>
                <input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data *</label>
                <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observação</label>
              <textarea value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.descricao.trim() || !Number(form.valor)} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Receitas;
