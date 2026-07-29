import React, { useEffect, useState } from "react";
import { Plus, Check, X, Clock3, CheckCircle2, ArrowRight } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { saquesService, WithdrawalRequest, WithdrawalStatus } from "../../../../services/gestao-operacional.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, SaqueStatusBadge, fmtBRL, fmtData } from "../../components/shared";

const STATUS_OPCOES: { value: WithdrawalStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "SOLICITADO", label: "Solicitado" },
  { value: "EM_ANALISE", label: "Em Análise" },
  { value: "APROVADO", label: "Aprovado" },
  { value: "PROCESSANDO", label: "Processando" },
  { value: "PAGO", label: "Pago" },
  { value: "REJEITADO", label: "Rejeitado" },
];

const SaquesPage: React.FC = () => {
  const rede = useRedeVisao();
  const [saques, setSaques] = useState<WithdrawalRequest[]>([]);
  const [stats, setStats] = useState<{ pendentesValor: number; pendentesCount: number; pagosValor: number; pagosCount: number } | null>(null);
  const [filtroStatus, setFiltroStatus] = useState<WithdrawalStatus | "TODOS">("TODOS");
  const [loading, setLoading] = useState(true);

  const [modalNovo, setModalNovo] = useState(false);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [motoristaId, setMotoristaId] = useState("");
  const [valor, setValor] = useState("");
  const [chavePix, setChavePix] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [modalRejeitar, setModalRejeitar] = useState<WithdrawalRequest | null>(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      saquesService.list(rede.tenantId, filtroStatus === "TODOS" ? undefined : filtroStatus, 1, 50),
      saquesService.stats(rede.tenantId),
    ]).then(([s, st]) => { setSaques(s.data); setStats(st); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId, filtroStatus]);
  useEffect(() => { listarMotoristas({ tenantId: rede.tenantId, limit: 100 }).then((r) => setMotoristas(r.data)); }, [rede.tenantId]);

  const solicitar = async () => {
    if (!motoristaId || !valor) return;
    setSalvando(true);
    try {
      await saquesService.solicitar(motoristaId, Number(valor.replace(",", ".")), chavePix || undefined);
      setModalNovo(false); setMotoristaId(""); setValor(""); setChavePix("");
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  const acao = async (fn: () => Promise<unknown>) => { await fn(); carregar(); };

  const rejeitar = async () => {
    if (!modalRejeitar || !motivoRejeicao) return;
    await saquesService.rejeitar(modalRejeitar.id, motivoRejeicao);
    setModalRejeitar(null); setMotivoRejeicao("");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader
        title="Saques"
        subtitle="Fluxo completo: solicitado → em análise → aprovado → processando → pago (ou rejeitado)."
        actions={<button onClick={() => setModalNovo(true)} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]"><Plus size={15} /> Solicitar Saque</button>}
      />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
          <StatTile icon={<Clock3 size={16} />} label="Pendentes" value={fmtBRL(stats.pendentesValor)} sub={`${stats.pendentesCount} solicitação(ões)`} accent="text-amber-400" />
          <StatTile icon={<CheckCircle2 size={16} />} label="Pagos" value={fmtBRL(stats.pagosValor)} sub={`${stats.pagosCount} pago(s)`} accent="text-emerald-400" />
        </div>
      )}

      <SectionCard
        title="Solicitações"
        actions={
          <Select value={filtroStatus} onValueChange={(v) => setFiltroStatus(v as any)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUS_OPCOES.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
              <tr>
                <th className="px-4 py-2.5">Motorista</th><th className="px-4 py-2.5">Valor</th><th className="px-4 py-2.5">Chave Pix</th>
                <th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Solicitado</th><th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : saques.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Nenhuma solicitação de saque.</td></tr>
              ) : saques.map((s) => (
                <tr key={s.id} className="border-t border-neutral-800 hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5"><p className="font-semibold text-white">{s.motoristaNome}</p><p className="text-xs text-neutral-500">{s.motoristaCpf}</p></td>
                  <td className="px-4 py-2.5 font-semibold text-white">{fmtBRL(s.amount)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{s.pixKey}</td>
                  <td className="px-4 py-2.5"><SaqueStatusBadge status={s.status} /></td>
                  <td className="px-4 py-2.5 text-neutral-500">{fmtData(s.createdAt)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      {s.status === "SOLICITADO" && <button onClick={() => void acao(() => saquesService.emAnalise(s.id))} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs text-neutral-200 hover:bg-neutral-700">Analisar</button>}
                      {(s.status === "SOLICITADO" || s.status === "EM_ANALISE") && (
                        <>
                          <button onClick={() => void acao(() => saquesService.aprovar(s.id))} className="flex items-center gap-1 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"><Check size={12} /> Aprovar</button>
                          <button onClick={() => setModalRejeitar(s)} className="flex items-center gap-1 rounded-lg border border-red-800/40 bg-red-500/10 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/20"><X size={12} /> Rejeitar</button>
                        </>
                      )}
                      {s.status === "APROVADO" && <button onClick={() => void acao(() => saquesService.processar(s.id))} className="flex items-center gap-1 rounded-lg border border-blue-800/40 bg-blue-500/10 px-2.5 py-1 text-xs text-blue-300 hover:bg-blue-500/20"><ArrowRight size={12} /> Processar</button>}
                      {(s.status === "APROVADO" || s.status === "PROCESSANDO") && <button onClick={() => void acao(() => saquesService.pagar(s.id))} className="flex items-center gap-1 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/20"><CheckCircle2 size={12} /> Pagar</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalNovo} onOpenChange={setModalNovo}>
        <DialogContent>
          <DialogHeader><DialogTitle>Solicitar Saque</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Motorista</label>
              <Select value={motoristaId} onValueChange={setMotoristaId}>
                <SelectTrigger><SelectValue placeholder="Selecionar motorista" /></SelectTrigger>
                <SelectContent>{motoristas.map((m) => <SelectItem key={m.id} value={m.id}>{m.name} — {m.cpf}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Input label="Valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
            <Input label="Chave Pix (opcional — usa a da carteira se vazio)" value={chavePix} onChange={(e) => setChavePix(e.target.value)} />
          </div>
          <DialogFooter>
            <button onClick={() => setModalNovo(false)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            <button onClick={() => void solicitar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Enviando..." : "Solicitar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!modalRejeitar} onOpenChange={(o) => !o && setModalRejeitar(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rejeitar Saque</DialogTitle></DialogHeader>
          <Input label="Motivo da rejeição" value={motivoRejeicao} onChange={(e) => setMotivoRejeicao(e.target.value)} placeholder="Ex.: documentação pendente" />
          <DialogFooter>
            <button onClick={() => setModalRejeitar(null)} className="rounded-lg border border-neutral-700 px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            <button onClick={() => void rejeitar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500">Rejeitar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SaquesPage;
