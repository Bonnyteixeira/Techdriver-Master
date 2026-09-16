import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Folders, TrendingUp, TrendingDown, Scale } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { centrosCustoService, CentroCusto, receitasManuaisService, ReceitaManual, despesasService, Despesa } from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, StatTile } from "../../components/shared";

interface FormCentro { nome: string; descricao: string; responsavel: string; }
const FORM_VAZIO: FormCentro = { nome: "", descricao: "", responsavel: "" };

const CentrosCusto: React.FC = () => {
  const rede = useRedeVisao();
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [receitas, setReceitas] = useState<ReceitaManual[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormCentro>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    Promise.all([centrosCustoService.list(rede.tenantId), receitasManuaisService.list(rede.tenantId), despesasService.list(rede.tenantId)])
      .then(([c, r, d]) => { setCentros(c); setReceitas(r); setDespesas(d); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const resultadoPorCentro = useMemo(() => {
    const mapa = new Map<string, { receitas: number; despesas: number }>();
    receitas.forEach((r) => { if (!r.centroCustoId) return; const atual = mapa.get(r.centroCustoId) ?? { receitas: 0, despesas: 0 }; atual.receitas += r.valor; mapa.set(r.centroCustoId, atual); });
    despesas.filter((d) => d.status !== "CANCELADO").forEach((d) => { if (!d.centroCustoId) return; const atual = mapa.get(d.centroCustoId) ?? { receitas: 0, despesas: 0 }; atual.despesas += d.valor; mapa.set(d.centroCustoId, atual); });
    return mapa;
  }, [receitas, despesas]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (c: CentroCusto) => { setForm({ nome: c.nome, descricao: c.descricao ?? "", responsavel: c.responsavel ?? "" }); setEditandoId(c.id); setModalAberto(true); };

  const salvar = async () => {
    if (!form.nome.trim()) return;
    const payload = { nome: form.nome.trim(), descricao: form.descricao.trim() || undefined, responsavel: form.responsavel.trim() || undefined };
    if (editandoId) await centrosCustoService.update(editandoId, payload);
    else await centrosCustoService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalAberto(false);
    carregar();
  };

  const remover = async (c: CentroCusto) => {
    if (!window.confirm(`Excluir o centro de custo "${c.nome}"?`)) return;
    await centrosCustoService.remove(c.id);
    carregar();
  };

  const totalReceitasCentros = Array.from(resultadoPorCentro.values()).reduce((s, r) => s + r.receitas, 0);
  const totalDespesasCentros = Array.from(resultadoPorCentro.values()).reduce((s, r) => s + r.despesas, 0);
  const resultadoConsolidado = totalReceitasCentros - totalDespesasCentros;

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader
        title="Centros de Custos"
        subtitle="Organização financeira por área — Operações, Marketing, Financeiro, RH, Tecnologia..."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Centro de Custo</button>}
      />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Folders size={18} />} label="Centros de Custos" value={loading ? "—" : centros.length} accent="#3C82FF" />
        <StatTile icon={<TrendingUp size={18} />} label="Receitas Totais" value={loading ? "—" : fmtBRL(totalReceitasCentros)} accent="#22C55E" />
        <StatTile icon={<TrendingDown size={18} />} label="Despesas Totais" value={loading ? "—" : fmtBRL(totalDespesasCentros)} accent="#EF4444" />
        <StatTile icon={<Scale size={18} />} label="Resultado Consolidado" value={loading ? "—" : fmtBRL(resultadoConsolidado)} accent={resultadoConsolidado >= 0 ? "#22C55E" : "#EF4444"} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Centro de Custo</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3 text-right">Receitas</th>
              <th className="px-4 py-3 text-right">Despesas</th>
              <th className="px-4 py-3 text-right">Resultado</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : centros.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum centro de custo cadastrado.</td></tr>
            ) : centros.map((c) => {
              const r = resultadoPorCentro.get(c.id) ?? { receitas: 0, despesas: 0 };
              const resultado = r.receitas - r.despesas;
              return (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{c.nome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{c.responsavel || "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-emerald-400">{fmtBRL(r.receitas)}</td>
                  <td className="px-4 py-2.5 align-middle text-right text-red-400">{fmtBRL(r.despesas)}</td>
                  <td className={`px-4 py-2.5 align-middle text-right font-semibold ${resultado >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtBRL(resultado)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirEdicao(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                      <button onClick={() => void remover(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editandoId ? "Editar Centro de Custo" : "Novo Centro de Custo"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Operações, Marketing, RH..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
              <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentrosCusto;
