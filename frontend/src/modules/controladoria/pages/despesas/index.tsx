import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Download, Paperclip, CheckCircle2, Clock, AlertTriangle, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { CategoriaSelect } from "../../../../components/ui/categoria-select";
import {
  despesasService, Despesa, CATEGORIAS_DESPESA, CategoriaDespesa, StatusDespesa, FormaPagamentoDespesa, PeriodicidadeDespesa,
  centrosCustoService, CentroCusto,
} from "../../../../services/controladoria-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile, StatusDespesaBadge, AutomaticaBadge, exportarCsv } from "../../components/shared";
import { useReceitasAutomaticas } from "../../hooks";

interface FormDespesa {
  descricao: string; categoria: CategoriaDespesa; fornecedor: string; centroCustoId: string;
  formaPagamento: FormaPagamentoDespesa; documentoFiscal: string;
  valor: string; competencia: string; vencimento: string; dataPagamento: string; status: StatusDespesa;
  anexo: File | null; anexoAtual: string | null; anexoNomeAtual: string | null;
  recorrente: boolean; periodicidade: PeriodicidadeDespesa;
}
const FORM_VAZIO: FormDespesa = {
  descricao: "", categoria: "Outros Custos", fornecedor: "", centroCustoId: "",
  formaPagamento: "PIX", documentoFiscal: "",
  valor: "", competencia: new Date().toISOString().slice(0, 7), vencimento: "", dataPagamento: "", status: "PENDENTE",
  anexo: null, anexoAtual: null, anexoNomeAtual: null,
  recorrente: false, periodicidade: "MENSAL",
};

function lerArquivo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const Despesas: React.FC = () => {
  const rede = useRedeVisao();
  const { despesas: despesasAuto, loading: loadingAuto } = useReceitasAutomaticas(rede.tenantId, rede.isMaster, rede.tenants);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormDespesa>(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<"TODAS" | StatusDespesa>("TODAS");

  const carregar = () => {
    setLoading(true);
    Promise.all([despesasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId)])
      .then(([d, c]) => { setDespesas(d); setCentros(c); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.id, c.nome])), [centros]);
  const filtradas = useMemo(() => filtroStatus === "TODAS" ? despesas : despesas.filter((d) => d.status === filtroStatus), [despesas, filtroStatus]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (d: Despesa) => {
    setForm({
      descricao: d.descricao, categoria: d.categoria, fornecedor: d.fornecedor ?? "", centroCustoId: d.centroCustoId ?? "",
      formaPagamento: d.formaPagamento, documentoFiscal: d.documentoFiscal ?? "",
      valor: String(d.valor), competencia: d.competencia, vencimento: d.vencimento, dataPagamento: d.dataPagamento?.slice(0, 10) ?? "", status: d.status,
      anexo: null, anexoAtual: d.anexo ?? null, anexoNomeAtual: d.anexoNome ?? null,
      recorrente: d.recorrente, periodicidade: d.periodicidade ?? "MENSAL",
    });
    setEditandoId(d.id);
    setModalAberto(true);
  };

  const salvar = async () => {
    const valor = Number(form.valor);
    if (!form.descricao.trim() || !valor || !form.vencimento) return;
    let anexo = form.anexoAtual;
    let anexoNome = form.anexoNomeAtual;
    if (form.anexo) { anexo = await lerArquivo(form.anexo); anexoNome = form.anexo.name; }
    const payload = {
      descricao: form.descricao.trim(), categoria: form.categoria, fornecedor: form.fornecedor.trim() || undefined,
      centroCustoId: form.centroCustoId || null, formaPagamento: form.formaPagamento, documentoFiscal: form.documentoFiscal.trim() || undefined,
      valor, competencia: form.competencia, vencimento: form.vencimento, dataPagamento: form.dataPagamento || null, status: form.status,
      anexo, anexoNome, recorrente: form.recorrente, periodicidade: form.recorrente ? form.periodicidade : null,
    };
    if (editandoId) await despesasService.update(editandoId, payload);
    else await despesasService.create({ ...payload, tenantId: rede.tenantId ?? "" });
    setModalAberto(false);
    carregar();
  };

  const remover = async (d: Despesa) => {
    if (!window.confirm(`Excluir a despesa "${d.descricao}"?`)) return;
    await despesasService.remove(d.id);
    carregar();
  };

  const exportar = () => {
    const header = ["Descrição", "Categoria", "Centro de Custo", "Valor", "Competência", "Vencimento", "Status"];
    const rows = filtradas.map((d) => [d.descricao, d.categoria, (d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "—", d.valor, d.competencia, fmtDate(d.vencimento), d.status]);
    exportarCsv("despesas-controladoria", header, rows);
  };

  const totalPago = despesas.filter((d) => d.status === "PAGO").reduce((s, d) => s + d.valor, 0);
  const totalPendente = despesas.filter((d) => d.status === "PENDENTE").reduce((s, d) => s + d.valor, 0);
  const totalVencido = despesas.filter((d) => d.status === "VENCIDO").reduce((s, d) => s + d.valor, 0);
  const totalGeralDespesas = despesas.reduce((s, d) => s + d.valor, 0);

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader
        title="Despesas"
        subtitle="Gestão de despesas — atualiza automaticamente Fluxo de Caixa, DRE e Dashboard."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Despesa</button>
          </>
        }
      />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<CheckCircle2 size={18} />} label="Total Pago" value={loading ? "—" : fmtBRL(totalPago)} accent="#22C55E" />
        <StatTile icon={<Clock size={18} />} label="Total Pendente" value={loading ? "—" : fmtBRL(totalPendente)} accent="#F59E0B" />
        <StatTile icon={<AlertTriangle size={18} />} label="Total Vencido" value={loading ? "—" : fmtBRL(totalVencido)} accent="#EF4444" />
        <StatTile icon={<Wallet size={18} />} label="Total Geral" value={loading ? "—" : fmtBRL(totalGeralDespesas)} accent="#3C82FF" />
      </div>

      {(loadingAuto || despesasAuto.length > 0) && (
        <SectionCard title="Despesas Automáticas" description="Royalties e taxas devidos à Matriz, calculados automaticamente — não editáveis aqui." accent="#3C82FF">
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr><th className="px-4 py-2.5">Descrição</th><th className="px-4 py-2.5">Categoria</th><th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5 text-right">Valor</th><th className="px-4 py-2.5">Origem</th></tr>
              </thead>
              <tbody>
                {loadingAuto ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-neutral-500">Carregando...</td></tr>
                ) : despesasAuto.map((d) => (
                  <tr key={d.id} className="border-b border-neutral-800">
                    <td className="px-4 py-2.5 font-semibold text-white">{d.descricao}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{d.categoria}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{fmtDate(d.data)}</td>
                    <td className="px-4 py-2.5 text-right text-red-400">{fmtBRL(d.valor)}</td>
                    <td className="px-4 py-2.5"><AutomaticaBadge /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(["TODAS", "PAGO", "PENDENTE", "VENCIDO", "CANCELADO"] as const).map((s) => (
          <button key={s} onClick={() => setFiltroStatus(s)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroStatus === s ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>
            {s === "TODAS" ? "Todas" : s.charAt(0) + s.slice(1).toLowerCase()}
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
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtradas.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma despesa cadastrada.</td></tr>
            ) : filtradas.map((d) => (
              <tr key={d.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">
                  <span className="flex items-center gap-1.5">{d.descricao} {d.anexo && <Paperclip size={12} className="text-neutral-500" />} {d.recorrente && <span className="rounded border border-neutral-700 px-1 text-[10px] text-neutral-400">Recorrente</span>}</span>
                </td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{d.categoria}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{(d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "—"}</td>
                <td className="px-4 py-2.5 align-middle text-red-400">{fmtBRL(d.valor)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(d.vencimento)}</td>
                <td className="px-4 py-2.5 align-middle"><StatusDespesaBadge status={d.status} /></td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => abrirEdicao(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                    <button onClick={() => void remover(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Despesa" : "Nova Despesa"}</DialogTitle></DialogHeader>
          <div className="space-y-5">
            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Gerais</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição *</label>
                  <input value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria *</label>
                  <CategoriaSelect value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} opcoes={CATEGORIAS_DESPESA} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Fornecedor</label>
                  <input value={form.fornecedor} onChange={(e) => setForm({ ...form, fornecedor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Centro de Custo *</label>
                  <select value={form.centroCustoId} onChange={(e) => setForm({ ...form, centroCustoId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="">Selecione</option>
                    {centros.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Forma de Pagamento *</label>
                  <select value={form.formaPagamento} onChange={(e) => setForm({ ...form, formaPagamento: e.target.value as FormaPagamentoDespesa })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="PIX">PIX</option><option value="BOLETO">Boleto</option><option value="CARTAO">Cartão</option>
                    <option value="TRANSFERENCIA">Transferência</option><option value="DINHEIRO">Dinheiro</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Documento Fiscal</label>
                  <input value={form.documentoFiscal} onChange={(e) => setForm({ ...form, documentoFiscal: e.target.value })} placeholder="Nº NF-e" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Financeiros</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Valor *</label>
                  <input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Competência * (AAAA-MM)</label>
                  <input type="month" value={form.competencia} onChange={(e) => setForm({ ...form, competencia: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data de Vencimento *</label>
                  <input type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data de Pagamento</label>
                  <input type="date" value={form.dataPagamento} onChange={(e) => setForm({ ...form, dataPagamento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusDespesa })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="PAGO">Pago</option><option value="PENDENTE">Pendente</option><option value="VENCIDO">Vencido</option><option value="CANCELADO">Cancelado</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Anexo <span className="normal-case text-neutral-600">(PDF, XML, JPG, PNG, ZIP)</span></label>
                  <input type="file" accept=".pdf,.xml,.jpg,.jpeg,.png,.zip" onChange={(e) => setForm({ ...form, anexo: e.target.files?.[0] ?? null })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs text-white outline-none file:mr-2 file:rounded-md file:border-0 file:bg-neutral-700 file:px-2.5 file:py-1 file:text-white" />
                  {form.anexoNomeAtual && !form.anexo && <p className="mt-1 text-[11px] text-neutral-500">Atual: {form.anexoNomeAtual}</p>}
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <label className="flex items-center gap-2 text-sm text-neutral-300">
                <input type="checkbox" checked={form.recorrente} onChange={(e) => setForm({ ...form, recorrente: e.target.checked })} className="h-4 w-4 accent-[#0055FF]" />
                Despesa Recorrente
              </label>
              {form.recorrente && (
                <div className="mt-2.5 space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Periodicidade</label>
                  <select value={form.periodicidade} onChange={(e) => setForm({ ...form, periodicidade: e.target.value as PeriodicidadeDespesa })} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    <option value="MENSAL">Mensal</option><option value="SEMANAL">Semanal</option><option value="ANUAL">Anual</option>
                  </select>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.descricao.trim() || !Number(form.valor) || !form.vencimento} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Despesas;
