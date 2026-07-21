import React, { useEffect, useMemo, useState } from "react";
import { Download, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { supportService, SupportTicket, TicketCategory } from "../../../../services/support.service";
import {
  exportarCsv, PrioridadeBadge, SectionCard, StatusChamadoBadge, SuportePageHeader, SuporteTopNav, TenantSelectField,
} from "../../components/shared";

const TIPOS_SOLICITACAO: { label: string; category: TicketCategory }[] = [
  { label: "Solicitação Comercial", category: "MARKETING" },
  { label: "Solicitação Financeira", category: "FINANCEIRO" },
  { label: "Solicitação Jurídica", category: "JURIDICO" },
  { label: "Solicitação Operacional", category: "OPERACIONAL" },
  { label: "Solicitação de Integração", category: "TECNICO" },
  { label: "Solicitação de Ajuste", category: "OUTRO" },
];

const FORM_VAZIO = { tenantId: "", subject: "", tipo: TIPOS_SOLICITACAO[0].label, description: "" };

const SolicitacoesPage: React.FC = () => {
  const rede = useRedeVisao();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [filtroTipo, setFiltroTipo] = useState("");

  const carregar = () => {
    setLoading(true);
    supportService.list({ tenantId: rede.tenantId, tipo: "SOLICITACAO" }).then(setTickets).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroTipo ? tickets.filter((t) => t.subcategoria === filtroTipo) : tickets, [tickets, filtroTipo]);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.subject.trim() || !form.description.trim()) return;
    setSalvando(true);
    const tipoSel = TIPOS_SOLICITACAO.find((t) => t.label === form.tipo)!;
    await supportService.create({
      tenantId, subject: form.subject, description: form.description, category: tipoSel.category,
      tipo: "SOLICITACAO", subcategoria: tipoSel.label,
    });
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const resolver = async (t: SupportTicket) => {
    const notas = window.prompt("Notas de resolução:");
    if (notas === null) return;
    const atualizado = await supportService.resolve(t.id, notas || "Resolvido").catch(() => null);
    if (atualizado) setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
  };

  const exportar = () => {
    const header = ["Protocolo", "Tipo", "Assunto", "Status", "Aberto em"];
    const rows = filtrados.map((t) => [t.protocolo ?? "—", t.subcategoria ?? "—", t.subject, t.status, fmtDateTime(t.createdAt)]);
    exportarCsv("solicitacoes-suporte", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Solicitações"
        subtitle="Controle de demandas administrativas, comerciais, financeiras e jurídicas."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Solicitação</button>
          </>
        }
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Tipo</label>
          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {TIPOS_SOLICITACAO.map((t) => <option key={t.label} value={t.label}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <SectionCard title="Solicitações" description={`${filtrados.length} solicitação(ões) encontrada(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Protocolo</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Assunto</th>
                <th className="px-4 py-2.5">Prioridade</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Aberto em</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhuma solicitação registrada.</td></tr>
              ) : filtrados.map((t) => (
                <tr key={t.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs text-[#3C82FF]">{t.protocolo ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{t.subcategoria}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-200">{t.subject}</td>
                  <td className="px-4 py-2.5 align-middle"><PrioridadeBadge prioridade={t.priority} /></td>
                  <td className="px-4 py-2.5 align-middle"><StatusChamadoBadge status={t.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(t.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    {t.status !== "RESOLVIDO" && t.status !== "FECHADO" && (
                      <button onClick={() => void resolver(t)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-300 transition hover:border-emerald-600">Resolver</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Solicitação</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_SOLICITACAO.map((t) => <option key={t.label} value={t.label}>{t.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Assunto</label>
              <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.subject.trim() || !form.description.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Enviando..." : "Registrar Solicitação"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SolicitacoesPage;
