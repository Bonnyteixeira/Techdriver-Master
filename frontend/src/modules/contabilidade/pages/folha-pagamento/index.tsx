import React, { useEffect, useMemo, useState } from "react";
import { Users, Wallet, Landmark, CheckCircle2, Plus, Pencil, Trash2, Info } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import NumberInput from "../../../../components/ui/number-input";
import {
  folhaPagamentoService, LancamentoFolha, StatusFolha,
} from "../../../../services/contabilidade-mock.service";
import { funcionariosService, Funcionario } from "../../../../services/recursos-humanos-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate, fmtBRL } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, StatTile, StatusFolhaBadge } from "../../components/shared";

const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-blue-500";
const labelCls = "text-xs uppercase tracking-[0.15em] text-neutral-400";

interface FormLancamento {
  funcionarioId: string;
  competencia: string;
  salarioBase: number;
  descontoInss: number;
  descontoIrrf: number;
  outrosDescontos: number;
  valeTransporte: number;
  valeRefeicao: number;
  outrosBeneficios: number;
  status: StatusFolha;
  dataPagamento: string;
  observacoes: string;
}

const FORM_VAZIO: FormLancamento = {
  funcionarioId: "", competencia: "", salarioBase: 0, descontoInss: 0, descontoIrrf: 0, outrosDescontos: 0,
  valeTransporte: 0, valeRefeicao: 0, outrosBeneficios: 0, status: "PENDENTE", dataPagamento: "", observacoes: "",
};

const FolhaPagamento: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";

  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoFolha[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormLancamento>(FORM_VAZIO);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      funcionariosService.list(rede.tenantId),
      folhaPagamentoService.list(rede.tenantId),
    ]).then(([f, l]) => { setFuncionarios(f); setLancamentos(l); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const valorLiquidoPreview = useMemo(() => {
    const descontos = form.descontoInss + form.descontoIrrf + form.outrosDescontos;
    const beneficios = form.valeTransporte + form.valeRefeicao + form.outrosBeneficios;
    return form.salarioBase - descontos + beneficios;
  }, [form]);

  const totalLiquido = useMemo(() => lancamentos.reduce((acc, l) => acc + l.valorLiquido, 0), [lancamentos]);
  const pendentes = lancamentos.filter((l) => l.status === "PENDENTE").length;
  const pagas = lancamentos.filter((l) => l.status === "PAGA").length;

  const abrirNovo = () => { setForm(FORM_VAZIO); setEditandoId(null); setModalAberto(true); };
  const abrirEdicao = (l: LancamentoFolha) => {
    setForm({
      funcionarioId: l.funcionarioId, competencia: l.competencia, salarioBase: l.salarioBase,
      descontoInss: l.descontoInss, descontoIrrf: l.descontoIrrf, outrosDescontos: l.outrosDescontos,
      valeTransporte: l.valeTransporte, valeRefeicao: l.valeRefeicao, outrosBeneficios: l.outrosBeneficios,
      status: l.status, dataPagamento: l.dataPagamento ?? "", observacoes: l.observacoes ?? "",
    });
    setEditandoId(l.id);
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.funcionarioId || !form.competencia.trim() || form.salarioBase <= 0) return;
    const payload = {
      funcionarioId: form.funcionarioId,
      competencia: form.competencia.trim(),
      salarioBase: form.salarioBase,
      descontoInss: form.descontoInss,
      descontoIrrf: form.descontoIrrf,
      outrosDescontos: form.outrosDescontos,
      valeTransporte: form.valeTransporte,
      valeRefeicao: form.valeRefeicao,
      outrosBeneficios: form.outrosBeneficios,
      status: form.status,
      dataPagamento: form.dataPagamento || null,
      observacoes: form.observacoes.trim() || undefined,
    };
    if (editandoId) await folhaPagamentoService.update(editandoId, payload, autor);
    else await folhaPagamentoService.create({ ...payload, tenantId: rede.tenantId ?? "" }, autor);
    setModalAberto(false);
    carregar();
  };

  const remover = async (l: LancamentoFolha) => {
    if (!window.confirm(`Excluir o lançamento de "${l.funcionarioNome}" (${l.competencia})?`)) return;
    await folhaPagamentoService.remove(l.id, autor);
    setMensagem(`Lançamento de ${l.funcionarioNome} excluído.`);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader
        title="Folha de Pagamento"
        subtitle="Processamento da folha de pagamento com base nos funcionários reais do Recursos Humanos."
        actions={<button onClick={abrirNovo} disabled={funcionarios.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Plus size={16} /> Novo Lançamento</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">{mensagem}</div>}
      {funcionarios.length === 0 && !loading && (
        <div className="rounded-xl border border-amber-800/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">Cadastre funcionários no módulo Recursos Humanos antes de processar a folha.</div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Users size={18} />} label="Funcionários" value={loading ? "—" : funcionarios.length} accent="text-[#3C82FF]" />
        <StatTile icon={<Wallet size={18} />} label="Lançamentos" value={loading ? "—" : lancamentos.length} accent="text-emerald-400" />
        <StatTile icon={<Landmark size={18} />} label="Total Líquido" value={loading ? "—" : fmtBRL(totalLiquido)} accent="text-[#3C82FF]" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Pendentes / Pagas" value={loading ? "—" : `${pendentes} / ${pagas}`} accent="text-amber-400" />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>Controle de férias ainda não é modelado no módulo Recursos Humanos — assim que existir, aparecerá aqui automaticamente.</p>
      </div>

      <SectionCard title="Lançamentos de Folha" description="Processamento por funcionário e competência.">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Funcionário</th>
                <th className="px-4 py-2.5">Competência</th>
                <th className="px-4 py-2.5">Salário Base</th>
                <th className="px-4 py-2.5">Valor Líquido</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Pagamento</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : lancamentos.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">Nenhum lançamento de folha cadastrado.</td></tr>
              ) : lancamentos.map((l) => (
                <tr key={l.id} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 font-semibold text-white">{l.funcionarioNome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.competencia}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtBRL(l.salarioBase)}</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-400">{fmtBRL(l.valorLiquido)}</td>
                  <td className="px-4 py-2.5"><StatusFolhaBadge status={l.status} /></td>
                  <td className="px-4 py-2.5 text-neutral-400">{l.dataPagamento ? fmtDate(l.dataPagamento) : "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirEdicao(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                      <button onClick={() => void remover(l)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Lançamento" : "Novo Lançamento de Folha"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className={labelCls}>Funcionário *</label>
                <select disabled={!!editandoId} value={form.funcionarioId} onChange={(e) => setForm({ ...form, funcionarioId: e.target.value })} className={`${inputCls} disabled:opacity-60`}>
                  <option value="">Selecione</option>
                  {funcionarios.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className={labelCls}>Competência * (MM/AAAA)</label>
                <input value={form.competencia} onChange={(e) => setForm({ ...form, competencia: e.target.value })} placeholder="07/2026" className={inputCls} />
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Proventos</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className={labelCls}>Salário Base *</label>
                  <NumberInput value={form.salarioBase} onChange={(n) => setForm({ ...form, salarioBase: n })} className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Vale Transporte</label>
                  <NumberInput value={form.valeTransporte} onChange={(n) => setForm({ ...form, valeTransporte: n })} className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Vale Refeição</label>
                  <NumberInput value={form.valeRefeicao} onChange={(n) => setForm({ ...form, valeRefeicao: n })} className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Outros Benefícios</label>
                  <NumberInput value={form.outrosBeneficios} onChange={(n) => setForm({ ...form, outrosBeneficios: n })} className={inputCls} />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Descontos</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className={labelCls}>INSS</label>
                  <NumberInput value={form.descontoInss} onChange={(n) => setForm({ ...form, descontoInss: n })} className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>IRRF</label>
                  <NumberInput value={form.descontoIrrf} onChange={(n) => setForm({ ...form, descontoIrrf: n })} className={inputCls} />
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Outros Descontos</label>
                  <NumberInput value={form.outrosDescontos} onChange={(n) => setForm({ ...form, outrosDescontos: n })} className={inputCls} />
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className={labelCls}>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusFolha })} className={inputCls}>
                    <option value="PENDENTE">Pendente</option>
                    <option value="PROCESSADA">Processada</option>
                    <option value="PAGA">Paga</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className={labelCls}>Data de Pagamento</label>
                  <input type="date" value={form.dataPagamento} onChange={(e) => setForm({ ...form, dataPagamento: e.target.value })} className={inputCls} />
                </div>
                <div className="flex flex-col justify-end space-y-1.5">
                  <label className={labelCls}>Valor Líquido (prévia)</label>
                  <p className="rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm font-semibold text-emerald-300">{fmtBRL(valorLiquidoPreview)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={labelCls}>Observações</label>
              <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className={inputCls} />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.funcionarioId || !form.competencia.trim() || form.salarioBase <= 0} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FolhaPagamento;
