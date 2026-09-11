import React, { useEffect, useState } from "react";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useAuth } from "../../../../contexts/AuthContext";
import { listarCidades, City } from "../../../../services/cities.service";
import {
  urbanIntelligenceService, UrbanEvent, UrbanEventTipo, UrbanEventImpacto, UrbanEventStatus,
} from "../../../../services/urban-intelligence.service";
import { CiuPageHeader, CiuTopNav, EmptyState, SectionCard } from "../../components/shared";
import { TableCard } from "../../../../components/ui/panel";

const TIPO_LABEL: Record<UrbanEventTipo, string> = {
  SHOW: "Show", FEIRA: "Feira", CONGRESSO: "Congresso", EXPOSICAO: "Exposição", ESPORTIVO: "Esportivo", FESTA_REGIONAL: "Festa Regional",
};
const IMPACTO_LABEL: Record<UrbanEventImpacto, string> = { BAIXO: "Baixo", MEDIO: "Médio", ALTO: "Alto", MUITO_ALTO: "Muito Alto" };
const STATUS_LABEL: Record<UrbanEventStatus, string> = { PLANEJADO: "Planejado", EM_ANDAMENTO: "Em Andamento", ENCERRADO: "Encerrado", CANCELADO: "Cancelado" };

const IMPACTO_COR: Record<UrbanEventImpacto, string> = {
  BAIXO: "bg-neutral-700/40 text-neutral-300",
  MEDIO: "bg-amber-500/10 text-amber-300",
  ALTO: "bg-orange-500/10 text-orange-300",
  MUITO_ALTO: "bg-red-500/10 text-red-300",
};

interface FormState {
  nome: string;
  tipo: UrbanEventTipo;
  cidadeId: string;
  dataInicio: string;
  dataFim: string;
  raioImpactoMetros: string;
  impactoEsperado: UrbanEventImpacto;
  status: UrbanEventStatus;
  local: string;
  descricao: string;
}

const FORM_VAZIO: FormState = {
  nome: "", tipo: "SHOW", cidadeId: "", dataInicio: "", dataFim: "", raioImpactoMetros: "1000",
  impactoEsperado: "MEDIO", status: "PLANEJADO", local: "", descricao: "",
};

function toDateTimeLocal(iso: string): string {
  return iso ? iso.slice(0, 16) : "";
}

const EventosUrbanos: React.FC = () => {
  const { user } = useAuth();
  const tenantId = user?.tenantId ?? undefined;

  const [eventos, setEventos] = useState<UrbanEvent[]>([]);
  const [cidades, setCidades] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<UrbanEvent | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState<FormState>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    urbanIntelligenceService.listUrbanEvents(tenantId).then(setEventos).catch(() => setEventos([])).finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { listarCidades({ tenantId }).then(setCidades).catch(() => setCidades([])); }, [tenantId]);

  const abrirNovo = () => { setEditando(null); setForm(FORM_VAZIO); setModalAberto(true); };
  const abrirEdicao = (ev: UrbanEvent) => {
    setEditando(ev);
    setForm({
      nome: ev.nome, tipo: ev.tipo, cidadeId: ev.cidadeId,
      dataInicio: toDateTimeLocal(ev.dataInicio), dataFim: toDateTimeLocal(ev.dataFim),
      raioImpactoMetros: String(ev.raioImpactoMetros), impactoEsperado: ev.impactoEsperado, status: ev.status,
      local: ev.local ?? "", descricao: ev.descricao ?? "",
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim() || !form.cidadeId || !form.dataInicio || !form.dataFim) return;
    setSalvando(true);
    const payload = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      cidadeId: form.cidadeId,
      dataInicio: new Date(form.dataInicio).toISOString(),
      dataFim: new Date(form.dataFim).toISOString(),
      raioImpactoMetros: Number(form.raioImpactoMetros) || 1000,
      impactoEsperado: form.impactoEsperado,
      status: form.status,
      local: form.local.trim() || undefined,
      descricao: form.descricao.trim() || undefined,
    };
    if (editando) await urbanIntelligenceService.updateUrbanEvent(editando.id, payload).catch(() => null);
    else await urbanIntelligenceService.createUrbanEvent(payload as any).catch(() => null);
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (ev: UrbanEvent) => {
    if (!window.confirm(`Excluir "${ev.nome}"?`)) return;
    await urbanIntelligenceService.removeUrbanEvent(ev.id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CiuPageHeader
        title="Eventos Urbanos"
        subtitle="Shows, feiras, congressos, exposições, eventos esportivos e festas regionais que impactam demanda e mapa de calor."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Evento</button>}
      />
      <CiuTopNav />

      <SectionCard title="Eventos Cadastrados" description={`${eventos.length} evento(s).`} accent>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : eventos.length === 0 ? (
          <EmptyState>Nenhum evento urbano cadastrado.</EmptyState>
        ) : (
          <TableCard className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">Cidade</th>
                  <th className="px-4 py-3">Período</th>
                  <th className="px-4 py-3">Impacto</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {eventos.map((ev) => (
                  <tr key={ev.id} className="border-b border-neutral-800 last:border-0">
                    <td className="px-4 py-2.5 font-semibold text-white"><span className="flex items-center gap-1.5"><CalendarClock size={14} className="text-amber-400" /> {ev.nome}</span></td>
                    <td className="px-4 py-2.5 text-neutral-300">{ev.cidadeNome}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{new Date(ev.dataInicio).toLocaleDateString("pt-BR")} – {new Date(ev.dataFim).toLocaleDateString("pt-BR")}</td>
                    <td className="px-4 py-2.5"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${IMPACTO_COR[ev.impactoEsperado]}`}>{IMPACTO_LABEL[ev.impactoEsperado]}</span></td>
                    <td className="px-4 py-2.5 text-neutral-300">{STATUS_LABEL[ev.status]}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => abrirEdicao(ev)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-[#0055FF] hover:text-white"><Pencil size={14} /></button>
                        <button onClick={() => void remover(ev)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editando ? "Editar Evento" : "Novo Evento Urbano"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Festival de Inverno" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as UrbanEventTipo })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {Object.entries(TIPO_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
                <select value={form.cidadeId} onChange={(e) => setForm({ ...form, cidadeId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="">Selecione</option>
                  {cidades.map((c) => <option key={c.id} value={c.id}>{c.name}/{c.state}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Início</label>
                <input type="datetime-local" value={form.dataInicio} onChange={(e) => setForm({ ...form, dataInicio: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Fim</label>
                <input type="datetime-local" value={form.dataFim} onChange={(e) => setForm({ ...form, dataFim: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Impacto Esperado</label>
                <select value={form.impactoEsperado} onChange={(e) => setForm({ ...form, impactoEsperado: e.target.value as UrbanEventImpacto })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {Object.entries(IMPACTO_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as UrbanEventStatus })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Raio de Impacto (m)</label>
                <input type="number" min={0} value={form.raioImpactoMetros} onChange={(e) => setForm({ ...form, raioImpactoMetros: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Local</label>
              <input value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.cidadeId || !form.dataInicio || !form.dataFim || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EventosUrbanos;
