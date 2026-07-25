import React, { useEffect, useState } from "react";
import { Plus, ShieldAlert } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { bloquearMotorista, listarMotoristas, Motorista, suspenderMotorista } from "../../../../services/motoristas.service";
import { AcaoDisciplinar, atividadesService, disciplinaService, TipoAcaoDisciplinar } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const MOTIVOS = ["Documentação Vencida", "Baixa Avaliação", "Fraude", "Solicitação Administrativa", "Inatividade"];
const TIPOS: { value: TipoAcaoDisciplinar; label: string }[] = [
  { value: "ADVERTENCIA", label: "Advertência" },
  { value: "SUSPENSAO", label: "Suspensão" },
  { value: "BLOQUEIO_PERMANENTE", label: "Bloqueio Permanente" },
];

const TIPO_CLS: Record<TipoAcaoDisciplinar, string> = {
  ADVERTENCIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  SUSPENSAO: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  BLOQUEIO_PERMANENTE: "text-red-300 bg-red-500/10 border-red-800/40",
};

const BloqueiosSuspensoes: React.FC = () => {
  const rede = useRedeVisao();
  const [acoes, setAcoes] = useState<AcaoDisciplinar[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const [form, setForm] = useState({ motoristaId: "", tipo: "ADVERTENCIA" as TipoAcaoDisciplinar, motivo: MOTIVOS[0], dataInicial: "", dataFinal: "", observacoes: "" });

  useEffect(() => {
    setLoading(true);
    Promise.all([disciplinaService.list(), listarMotoristas({ tenantId: rede.tenantId, limit: 100 })])
      .then(([lista, res]) => { setAcoes(lista); setMotoristas(res.data); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const abrirNovo = () => {
    setForm({ motoristaId: motoristas[0]?.id ?? "", tipo: "ADVERTENCIA", motivo: MOTIVOS[0], dataInicial: new Date().toISOString().slice(0, 10), dataFinal: "", observacoes: "" });
    setModalAberto(true);
  };

  const salvar = async () => {
    const motorista = motoristas.find((m) => m.id === form.motoristaId);
    if (!motorista) return;
    setSalvando(true);

    if (form.tipo === "SUSPENSAO") await suspenderMotorista(motorista.id, form.motivo).catch(() => null);
    if (form.tipo === "BLOQUEIO_PERMANENTE") await bloquearMotorista(motorista.id, form.motivo).catch(() => null);

    const nova = await disciplinaService.create({
      motoristaId: motorista.id, motoristaNome: motorista.name, tipo: form.tipo, motivo: form.motivo,
      observacoes: form.observacoes, dataInicial: form.dataInicial, dataFinal: form.dataFinal || null,
    });
    await atividadesService.registrar({
      motoristaId: motorista.id, motoristaNome: motorista.name,
      tipo: form.tipo === "BLOQUEIO_PERMANENTE" ? "BLOQUEIO" : form.tipo === "SUSPENSAO" ? "SUSPENSAO" : "ALTERACAO_CADASTRAL",
      descricao: `${TIPOS.find((t) => t.value === form.tipo)?.label}: ${form.motivo}`,
    });

    setAcoes((prev) => [nova, ...prev]);
    setSalvando(false);
    setModalAberto(false);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Bloqueios e Suspensões"
        subtitle="Central disciplinar dos motoristas da rede."
        helpKey="motoristas.bloqueios_suspensoes"
        back
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Ação</button>}
      />
      <MotoristasTopNav />
      <RedeVisaoBar />

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Período</th>
              <th className="px-4 py-3">Observações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : acoes.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma ação disciplinar registrada.</td></tr>
            ) : acoes.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.motoristaNome}</td>
                <td className="px-4 py-2.5 align-middle"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TIPO_CLS[a.tipo]}`}><ShieldAlert size={11} /> {TIPOS.find((t) => t.value === a.tipo)?.label}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.motivo}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(a.dataInicial).toLocaleDateString("pt-BR")}{a.dataFinal ? ` — ${new Date(a.dataFinal).toLocaleDateString("pt-BR")}` : ""}</td>
                <td className="px-4 py-2.5 align-middle max-w-xs truncate text-neutral-400" title={a.observacoes}>{a.observacoes || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Ação Disciplinar</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
              <select value={form.motoristaId} onChange={(e) => setForm({ ...form, motoristaId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoAcaoDisciplinar })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Motivo</label>
              <select value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {MOTIVOS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial</label>
              <input type="date" value={form.dataInicial} onChange={(e) => setForm({ ...form, dataInicial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final</label>
              <input type="date" value={form.dataFinal} onChange={(e) => setForm({ ...form, dataFinal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
              <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={3} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.motoristaId || salvando} onClick={() => void salvar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">{salvando ? "Salvando..." : "Registrar Ação"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BloqueiosSuspensoes;
