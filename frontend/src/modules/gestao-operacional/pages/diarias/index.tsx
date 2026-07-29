import React, { useEffect, useState } from "react";
import { Plus, CheckCircle2, Clock3, AlertTriangle } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { billingPlansService, DiariaPagamento, DiariaStats, DiariaStatus } from "../../../../services/billing-plans.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, DiariaStatusBadge, fmtBRL, fmtData } from "../../components/shared";

const STATUS_OPCOES: { value: DiariaStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" }, { value: "PENDENTE", label: "Pendente" }, { value: "ATRASADA", label: "Atrasada" }, { value: "PAGA", label: "Paga" },
];

const DiariasPage: React.FC = () => {
  const rede = useRedeVisao();
  const [diarias, setDiarias] = useState<DiariaPagamento[]>([]);
  const [stats, setStats] = useState<DiariaStats | null>(null);
  const [filtro, setFiltro] = useState<DiariaStatus | "TODOS">("TODOS");
  const [loading, setLoading] = useState(true);

  const [modalNovo, setModalNovo] = useState(false);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [motoristaId, setMotoristaId] = useState("");
  const [dataRef, setDataRef] = useState(new Date().toISOString().slice(0, 10));
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      billingPlansService.listarDiarias(rede.tenantId, filtro === "TODOS" ? undefined : filtro),
      billingPlansService.diariaStats(rede.tenantId),
    ]).then(([d, s]) => { setDiarias(d); setStats(s); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId, filtro]);
  useEffect(() => { listarMotoristas({ tenantId: rede.tenantId, limit: 100 }).then((r) => setMotoristas(r.data)); }, [rede.tenantId]);

  const registrar = async () => {
    if (!motoristaId) return;
    setSalvando(true);
    try {
      await billingPlansService.registrarDiaria(motoristaId, dataRef, valor ? Number(valor.replace(",", ".")) : undefined);
      setModalNovo(false); setMotoristaId(""); setValor("");
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  const pagar = async (id: string) => { await billingPlansService.pagarDiaria(id); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader
        title="Diárias"
        subtitle="Motoristas no modelo de cobrança por diária — confirmação de pagamento e atrasos."
        actions={<button onClick={() => setModalNovo(true)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]"><Plus size={15} /> Registrar Diária</button>}
      />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      {stats && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatTile icon={<CheckCircle2 size={16} />} label="Total Recebido" value={fmtBRL(stats.totalRecebido)} accent="text-emerald-400" />
          <StatTile icon={<Clock3 size={16} />} label="Pendente" value={fmtBRL(stats.totalPendenteValor)} sub={`${stats.totalPendenteCount} diária(s)`} accent="text-amber-400" />
          <StatTile icon={<AlertTriangle size={16} />} label="Atrasadas" value={diarias.filter((d) => d.status === "ATRASADA").length} accent="text-red-400" />
        </div>
      )}

      <SectionCard
        title="Diárias"
        actions={
          <Select value={filtro} onValueChange={(v) => setFiltro(v as any)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUS_OPCOES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
              <tr><th className="px-4 py-2.5">Motorista</th><th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5">Valor</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : diarias.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Nenhuma diária encontrada.</td></tr>
              ) : diarias.map((d) => (
                <tr key={d.id} className="border-t border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 font-semibold text-white">{d.motoristaNome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtData(d.referenceDate)}</td>
                  <td className="px-4 py-2.5 text-neutral-300">{fmtBRL(d.value)}</td>
                  <td className="px-4 py-2.5"><DiariaStatusBadge status={d.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    {d.status !== "PAGA" && <button onClick={() => void pagar(d.id)} className="rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20">Confirmar Pagamento</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalNovo} onOpenChange={setModalNovo}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar Diária</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Motorista</label>
              <Select value={motoristaId} onValueChange={setMotoristaId}>
                <SelectTrigger><SelectValue placeholder="Selecionar motorista" /></SelectTrigger>
                <SelectContent>{motoristas.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Input label="Data de referência" type="date" value={dataRef} onChange={(e) => setDataRef(e.target.value)} />
            <Input label="Valor (opcional — usa o valor do plano se vazio)" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </div>
          <DialogFooter>
            <button onClick={() => setModalNovo(false)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            <button onClick={() => void registrar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Registrar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DiariasPage;
