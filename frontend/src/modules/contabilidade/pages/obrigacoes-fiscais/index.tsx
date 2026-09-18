import React, { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, ClipboardList, Clock, CheckCircle2, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { obrigacoesFiscaisService, ObrigacaoFiscal, StatusObrigacao, NOMES_OBRIGACAO } from "../../../../services/contabilidade-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, StatTile, StatusObrigacaoBadge } from "../../components/shared";

interface FormObrigacao { nome: string; competencia: string; vencimento: string; status: StatusObrigacao; responsavel: string; }
const FORM_VAZIO: FormObrigacao = { nome: "DAS", competencia: "", vencimento: "", status: "PENDENTE", responsavel: "" };

const ObrigacoesFiscais: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [obrigacoes, setObrigacoes] = useState<ObrigacaoFiscal[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroStatus, setFiltroStatus] = useState<"TODAS" | StatusObrigacao>("TODAS");
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormObrigacao>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    obrigacoesFiscaisService.list(rede.tenantId).then(setObrigacoes).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => filtroStatus === "TODAS" ? obrigacoes : obrigacoes.filter((o) => o.status === filtroStatus), [obrigacoes, filtroStatus]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (o: ObrigacaoFiscal) => { setForm({ nome: o.nome, competencia: o.competencia, vencimento: o.vencimento, status: o.status, responsavel: o.responsavel }); setEditandoId(o.id); setModalAberto(true); };

  const salvar = async () => {
    if (!form.competencia || !form.vencimento) return;
    const payload = { ...form };
    if (editandoId) await obrigacoesFiscaisService.update(editandoId, payload, autor);
    else await obrigacoesFiscaisService.create({ ...payload, tenantId: rede.tenantId ?? "" }, autor);
    setModalAberto(false);
    carregar();
  };

  const remover = async (o: ObrigacaoFiscal) => {
    if (!window.confirm(`Excluir a obrigação "${o.nome}" (${o.competencia})?`)) return;
    await obrigacoesFiscaisService.remove(o.id, autor);
    carregar();
  };

  const pendentes = obrigacoes.filter((o) => o.status === "PENDENTE").length;
  const pagas = obrigacoes.filter((o) => o.status === "PAGA").length;
  const atrasadas = obrigacoes.filter((o) => o.status === "ATRASADA").length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader
        title="Obrigações Fiscais"
        subtitle="Controle das obrigações fiscais da Matriz e das Franquias."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Obrigação</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<ClipboardList size={18} />} label="Total de Obrigações" value={loading ? "—" : obrigacoes.length} accent="#3C82FF" />
        <StatTile icon={<Clock size={18} />} label="Pendentes" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Pagas" value={loading ? "—" : pagas} accent="#22C55E" />
        <StatTile icon={<AlertTriangle size={18} />} label="Atrasadas" value={loading ? "—" : atrasadas} accent="#EF4444" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["TODAS", "PENDENTE", "PAGA", "ATRASADA"] as const).map((s) => (
          <button key={s} onClick={() => setFiltroStatus(s)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroStatus === s ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>
            {s === "TODAS" ? "Todas" : s === "PENDENTE" ? "Pendente" : s === "PAGA" ? "Paga" : "Atrasada"}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Obrigação</th>
              <th className="px-4 py-3">Competência</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtradas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma obrigação fiscal cadastrada.</td></tr>
            ) : filtradas.map((o) => (
              <tr key={o.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{o.nome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{o.competencia}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(o.vencimento)}</td>
                <td className="px-4 py-2.5 align-middle"><StatusObrigacaoBadge status={o.status} /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{o.responsavel || "—"}</td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => abrirEdicao(o)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                    <button onClick={() => void remover(o)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editandoId ? "Editar Obrigação" : "Nova Obrigação"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Obrigação *</label>
              <select value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {NOMES_OBRIGACAO.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Competência * (MM/AAAA)</label>
                <input value={form.competencia} onChange={(e) => setForm({ ...form, competencia: e.target.value })} placeholder="07/2026" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Vencimento *</label>
                <input type="date" value={form.vencimento} onChange={(e) => setForm({ ...form, vencimento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusObrigacao })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="PENDENTE">Pendente</option>
                  <option value="PAGA">Paga</option>
                  <option value="ATRASADA">Atrasada</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
                <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.competencia || !form.vencimento} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ObrigacoesFiscais;
