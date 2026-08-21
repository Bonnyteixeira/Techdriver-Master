import React, { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, MessageSquareWarning } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { ComplaintCategory, complaintCategoriesService, TicketCategory } from "../../../../services/support.service";
import { SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";

const TICKET_CATEGORIAS: { value: TicketCategory; label: string }[] = [
  { value: "OPERACIONAL", label: "Operacional" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "TECNICO", label: "Técnico" },
  { value: "JURIDICO", label: "Jurídico" },
  { value: "MARKETING", label: "Marketing" },
  { value: "OUTRO", label: "Outro" },
];

const FORM_VAZIO = { tenantId: "", nome: "", ticketCategory: "OUTRO" as TicketCategory };

const CategoriasReclamacaoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [itens, setItens] = useState<ComplaintCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<ComplaintCategory | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    complaintCategoriesService.list(rede.tenantId).then(setItens).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setEditando(null); setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };
  const abrirEdicao = (c: ComplaintCategory) => { setEditando(c); setForm({ tenantId: c.tenantId ?? "", nome: c.nome, ticketCategory: c.ticketCategory }); setModalAberto(true); };

  const salvar = async () => {
    const alvoTenant = rede.isMaster ? (form.tenantId || null) : rede.tenantId;
    if (!form.nome.trim()) return;
    setSalvando(true);
    if (editando) await complaintCategoriesService.update(editando.id, { nome: form.nome, ticketCategory: form.ticketCategory });
    else await complaintCategoriesService.create({ nome: form.nome, ticketCategory: form.ticketCategory, ordem: itens.length }, alvoTenant);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const alternarAtivo = async (c: ComplaintCategory) => { await complaintCategoriesService.update(c.id, { ativo: !c.ativo }); carregar(); };
  const remover = async (c: ComplaintCategory) => { await complaintCategoriesService.remove(c.id); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Categorias de Reclamação"
        subtitle="Categorias exibidas na tela 'Fazer uma Reclamação' do app motorista — cada uma mapeada para um agrupamento real de tickets (Operacional/Financeiro/Técnico/Jurídico/Marketing/Outro)."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Categoria</button>}
      />
      <SuporteTopNav />

      <SectionCard title="Categorias" description={`${itens.length} categoria(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : itens.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-neutral-500">
            <MessageSquareWarning size={28} />
            <p className="text-sm">Nenhuma categoria cadastrada.</p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {itens.sort((a, b) => a.ordem - b.ordem).map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                <div>
                  <p className="font-semibold text-white">{c.nome}</p>
                  <p className="text-xs text-neutral-500">{TICKET_CATEGORIAS.find((t) => t.value === c.ticketCategory)?.label} · {c.tenantId ? "Só desta franquia" : "Rede inteira"}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => void alternarAtivo(c)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${c.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                    {c.ativo ? "Ativa" : "Inativa"}
                  </button>
                  <button onClick={() => abrirEdicao(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                  <button onClick={() => void remover(c)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Categoria" : "Nova Categoria"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            {!editando && <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} label="Franquia (vazio = rede inteira)" />}
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome (exibido no app)</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Documentação" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Agrupamento interno</label>
              <select value={form.ticketCategory} onChange={(e) => setForm({ ...form, ticketCategory: e.target.value as TicketCategory })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TICKET_CATEGORIAS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CategoriasReclamacaoPage;
