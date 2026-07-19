import React, { useEffect, useState } from "react";
import { AlertOctagon, Paperclip, Plus, X } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { ocorrenciasService, Ocorrencia, TipoOcorrencia, StatusOcorrencia } from "../../../../services/corridas-mock.service";
import { CorridasPageHeader, CorridasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const TIPOS: { value: TipoOcorrencia; label: string }[] = [
  { value: "RECLAMACAO", label: "Reclamação" },
  { value: "COBRANCA_INDEVIDA", label: "Cobrança Indevida" },
  { value: "ROTA_DIVERGENTE", label: "Rota Divergente" },
  { value: "COMPORTAMENTO_INADEQUADO", label: "Comportamento Inadequado" },
  { value: "OBJETO_PERDIDO", label: "Objeto Perdido" },
  { value: "PROBLEMA_OPERACIONAL", label: "Problema Operacional" },
];

const STATUS_CFG: Record<StatusOcorrencia, { label: string; cls: string }> = {
  ABERTA: { label: "Aberta", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
  EM_ANALISE: { label: "Em Análise", cls: "text-amber-300 bg-amber-500/10 border-amber-800/40" },
  RESOLVIDA: { label: "Resolvida", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  ENCERRADA: { label: "Encerrada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
};

const Ocorrencias: React.FC = () => {
  const rede = useRedeVisao();
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [statusFiltro, setStatusFiltro] = useState<StatusOcorrencia | "TODOS">("TODOS");

  const [form, setForm] = useState({ corridaId: "", tipo: "RECLAMACAO" as TipoOcorrencia, descricao: "", anexos: [] as string[] });

  const carregar = () => {
    setLoading(true);
    Promise.all([
      ocorrenciasService.list(rede.tenantId),
      listarCorridas({ tenantId: rede.tenantId, limit: 100 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([o, c, m, p]) => { setOcorrencias(o); setCorridas(c.data); setMotoristas(m.data); setPassageiros(p.data); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const motoristaPorId = new Map(motoristas.map((m) => [m.id, m]));
  const passageiroPorId = new Map(passageiros.map((p) => [p.id, p]));

  const filtradas = statusFiltro === "TODOS" ? ocorrencias : ocorrencias.filter((o) => o.status === statusFiltro);

  const abrirNovo = () => {
    setForm({ corridaId: corridas[0]?.id ?? "", tipo: "RECLAMACAO", descricao: "", anexos: [] });
    setModalAberto(true);
  };

  const handleAnexo = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === "string") setForm((prev) => ({ ...prev, anexos: [...prev.anexos, reader.result as string] })); };
    reader.readAsDataURL(file);
  };

  const salvar = async () => {
    const corrida = corridas.find((c) => c.id === form.corridaId);
    if (!corrida || !form.descricao.trim()) return;
    const motorista = corrida.motoristaId ? motoristaPorId.get(corrida.motoristaId) : null;
    const passageiro = passageiroPorId.get(corrida.passageiroId);
    const nova = await ocorrenciasService.create({
      tenantId: rede.tenantId, corridaId: corrida.id, corridaCodigo: corrida.id.slice(0, 8).toUpperCase(),
      motoristaId: motorista?.id ?? null, motoristaNome: motorista?.name ?? null,
      passageiroId: passageiro?.id ?? null, passageiroNome: passageiro?.name ?? null,
      tipo: form.tipo, descricao: form.descricao, anexos: form.anexos, status: "ABERTA",
    });
    setOcorrencias((prev) => [nova, ...prev]);
    setModalAberto(false);
  };

  const atualizarStatus = async (id: string, status: StatusOcorrencia) => {
    const atualizada = await ocorrenciasService.updateStatus(id, status);
    if (atualizada) setOcorrencias((prev) => prev.map((o) => (o.id === id ? atualizada : o)));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader
        title="Disputas e Ocorrências"
        subtitle="Registre e acompanhe reclamações e ocorrências das corridas."
        back
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Ocorrência</button>}
      />
      <CorridasTopNav />
      <RedeVisaoBar />

      <div className="flex flex-nowrap gap-2 overflow-x-auto">
        {(["TODOS", "ABERTA", "EM_ANALISE", "RESOLVIDA", "ENCERRADA"] as const).map((s) => (
          <button key={s} onClick={() => setStatusFiltro(s)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${statusFiltro === s ? "bg-[#0055FF] text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"}`}>
            {s === "TODOS" ? "Todos" : STATUS_CFG[s].label}
          </button>
        ))}
      </div>

      <div className="grid gap-3">
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando ocorrências...</p>
        ) : filtradas.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">Nenhuma ocorrência registrada.</p>
        ) : filtradas.map((o) => (
          <div key={o.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><AlertOctagon size={14} className="text-amber-400" /> {TIPOS.find((t) => t.value === o.tipo)?.label} — Corrida #{o.corridaCodigo}</p>
                <p className="mt-0.5 text-xs text-neutral-500">Motorista: {o.motoristaNome ?? "—"} · Passageiro: {o.passageiroNome ?? "—"} · {new Date(o.criadoEm).toLocaleString("pt-BR")}</p>
              </div>
              <select value={o.status} onChange={(e) => void atualizarStatus(o.id, e.target.value as StatusOcorrencia)} className={`rounded-full border px-3 py-1 text-xs font-semibold outline-none ${STATUS_CFG[o.status].cls}`}>
                {(Object.keys(STATUS_CFG) as StatusOcorrencia[]).map((s) => <option key={s} value={s} className="bg-neutral-900 text-white">{STATUS_CFG[s].label}</option>)}
              </select>
            </div>
            <p className="mt-2.5 text-sm text-neutral-300">{o.descricao}</p>
            {o.anexos.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {o.anexos.map((a, i) => <img key={i} src={a} alt={`Anexo ${i + 1}`} className="h-16 w-16 rounded-lg border border-neutral-800 object-cover" />)}
              </div>
            )}
          </div>
        ))}
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Nova Ocorrência</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Corrida</label>
              <select value={form.corridaId} onChange={(e) => setForm({ ...form, corridaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {corridas.map((c) => <option key={c.id} value={c.id}>#{c.id.slice(0, 8).toUpperCase()} — {c.origemEndereco} → {c.destinoEndereco}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoOcorrencia })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={4} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Anexos</label>
              <div className="flex flex-wrap gap-2">
                {form.anexos.map((a, i) => (
                  <div key={i} className="relative">
                    <img src={a} alt={`Anexo ${i + 1}`} className="h-16 w-16 rounded-lg border border-neutral-700 object-cover" />
                    <button type="button" onClick={() => setForm((prev) => ({ ...prev, anexos: prev.anexos.filter((_, idx) => idx !== i) }))} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"><X size={10} /></button>
                  </div>
                ))}
                <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-neutral-700 bg-neutral-950 text-neutral-500 transition hover:border-blue-500">
                  <Paperclip size={16} />
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAnexo(e.target.files?.[0] ?? undefined)} />
                </label>
              </div>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.corridaId || !form.descricao.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Registrar Ocorrência</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Ocorrencias;
