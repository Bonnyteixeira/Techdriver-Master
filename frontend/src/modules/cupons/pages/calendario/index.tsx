import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import {
  calendarioService, EventoCalendario, StatusEventoCalendario, TIPOS_EVENTO_CALENDARIO, TipoEventoCalendario,
} from "../../../../services/marketing-mock.service";
import { MarketingPageHeader, MarketingTopNav, SectionCard, StatusEventoBadge, TenantSelectField } from "../../components/shared";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const FORM_VAZIO = { tenantId: "", titulo: "", tipo: "CAMPANHA_FRANQUIA" as TipoEventoCalendario, data: "", descricao: "", status: "PLANEJADO" as StatusEventoCalendario };

const CalendarioPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [mesAtual, setMesAtual] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [eventos, setEventos] = useState<EventoCalendario[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<EventoCalendario | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [duplicando, setDuplicando] = useState<EventoCalendario | null>(null);
  const [novaDataDuplicar, setNovaDataDuplicar] = useState("");

  const carregar = () => {
    setLoading(true);
    calendarioService.list(rede.tenantId).then(setEventos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const diasDoMes = useMemo(() => {
    const ano = mesAtual.getFullYear(), mes = mesAtual.getMonth();
    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const totalDias = new Date(ano, mes + 1, 0).getDate();
    const dias: (number | null)[] = Array(primeiroDiaSemana).fill(null);
    for (let d = 1; d <= totalDias; d++) dias.push(d);
    return dias;
  }, [mesAtual]);

  const eventosPorDia = useMemo(() => {
    const mapa = new Map<number, EventoCalendario[]>();
    eventos.forEach((e) => {
      const d = new Date(e.data);
      if (d.getFullYear() === mesAtual.getFullYear() && d.getMonth() === mesAtual.getMonth()) {
        const dia = d.getDate();
        mapa.set(dia, [...(mapa.get(dia) ?? []), e]);
      }
    });
    return mapa;
  }, [eventos, mesAtual]);

  const abrirNovo = (dia?: number) => {
    setEditando(null);
    const data = dia ? new Date(mesAtual.getFullYear(), mesAtual.getMonth(), dia).toISOString().slice(0, 10) : "";
    setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "", data });
    setModalAberto(true);
  };

  const abrirEdicao = (e: EventoCalendario) => {
    setEditando(e);
    setForm({ tenantId: e.tenantId, titulo: e.titulo, tipo: e.tipo, data: e.data.slice(0, 10), descricao: e.descricao, status: e.status });
    setModalAberto(true);
  };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.titulo.trim() || !form.data) return;
    setSalvando(true);
    if (editando) {
      await calendarioService.update(editando.id, { titulo: form.titulo, tipo: form.tipo, data: form.data, descricao: form.descricao, status: form.status }, user?.name ?? "Sistema");
    } else {
      await calendarioService.create({ tenantId, titulo: form.titulo, tipo: form.tipo, data: form.data, descricao: form.descricao, status: form.status }, user?.name ?? "Sistema");
    }
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  const remover = async (e: EventoCalendario) => { await calendarioService.remove(e.id, user?.name ?? "Sistema"); carregar(); };
  const encerrar = async (e: EventoCalendario) => { await calendarioService.update(e.id, { status: "ENCERRADO" }, user?.name ?? "Sistema"); carregar(); };

  const confirmarDuplicar = async () => {
    if (!duplicando || !novaDataDuplicar) return;
    await calendarioService.duplicar(duplicando.id, novaDataDuplicar, user?.name ?? "Sistema");
    setDuplicando(null);
    setNovaDataDuplicar("");
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MarketingPageHeader
        title="Calendário Promocional"
        subtitle="Visualização mensal de datas comemorativas e campanhas planejadas."
        actions={<button onClick={() => abrirNovo()} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Evento</button>}
      />
      <MarketingTopNav />
      <RedeVisaoBar />

      <SectionCard
        title={mesAtual.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
        actions={
          <div className="flex items-center gap-1.5">
            <button onClick={() => setMesAtual((d) => { const n = new Date(d); n.setMonth(n.getMonth() - 1); return n; })} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><ChevronLeft size={16} /></button>
            <button onClick={() => setMesAtual((d) => { const n = new Date(d); n.setMonth(n.getMonth() + 1); return n; })} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><ChevronRight size={16} /></button>
          </div>
        }
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_SEMANA.map((d) => <div key={d} className="px-1 pb-1 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-500">{d}</div>)}
            {diasDoMes.map((dia, idx) => (
              <div
                key={idx}
                className={`min-h-[86px] rounded-lg border p-1.5 ${dia ? "border-neutral-800 bg-neutral-950 hover:border-neutral-700" : "border-transparent"} transition`}
                onClick={() => dia && eventosPorDia.get(dia) === undefined && abrirNovo(dia)}
              >
                {dia && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-400">{dia}</span>
                      <button onClick={(e) => { e.stopPropagation(); abrirNovo(dia); }} className="rounded p-0.5 text-neutral-600 hover:text-white transition"><Plus size={12} /></button>
                    </div>
                    <div className="mt-1 space-y-1">
                      {(eventosPorDia.get(dia) ?? []).map((ev) => (
                        <button key={ev.id} onClick={(e) => { e.stopPropagation(); abrirEdicao(ev); }} className="block w-full truncate rounded border border-blue-800/40 bg-blue-500/10 px-1.5 py-0.5 text-left text-[10px] font-semibold text-blue-300 hover:bg-blue-500/20 transition" title={ev.titulo}>
                          {ev.titulo}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Eventos do Mês" description={`${Array.from(eventosPorDia.values()).flat().length} evento(s) neste mês.`}>
        <div className="space-y-2">
          {Array.from(eventosPorDia.entries()).sort((a, b) => a[0] - b[0]).flatMap(([, evs]) => evs).map((ev) => (
            <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5">
              <div>
                <p className="text-sm font-semibold text-white">{ev.titulo}</p>
                <p className="text-xs text-neutral-500">{TIPOS_EVENTO_CALENDARIO.find((t) => t.value === ev.tipo)?.label} · {new Date(ev.data).toLocaleDateString("pt-BR")}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusEventoBadge status={ev.status} />
                <button onClick={() => abrirEdicao(ev)} title="Editar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-[#0055FF]"><Pencil size={13} /></button>
                <button onClick={() => { setDuplicando(ev); setNovaDataDuplicar(""); }} title="Duplicar" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-purple-600"><Copy size={13} /></button>
                {ev.status !== "ENCERRADO" && (
                  <button onClick={() => void encerrar(ev)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs font-semibold text-neutral-300 transition hover:border-amber-600">Encerrar</button>
                )}
                <button onClick={() => void remover(ev)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600"><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
          {Array.from(eventosPorDia.values()).flat().length === 0 && <p className="py-4 text-center text-sm text-neutral-400">Nenhum evento neste mês.</p>}
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editando ? "Editar Evento" : "Novo Evento"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoEventoCalendario })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_EVENTO_CALENDARIO.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
              <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            {editando && (
              <div className="space-y-2.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as StatusEventoCalendario })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  <option value="PLANEJADO">Planejado</option>
                  <option value="ATIVO">Ativo</option>
                  <option value="ENCERRADO">Encerrado</option>
                </select>
              </div>
            )}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.data || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{salvando ? "Salvando..." : editando ? "Salvar Alterações" : "Criar Evento"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!duplicando} onOpenChange={(v) => { if (!v) setDuplicando(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Duplicar Evento</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">{duplicando?.titulo}</p>
          <div className="space-y-2.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nova Data</label>
            <input type="date" value={novaDataDuplicar} onChange={(e) => setNovaDataDuplicar(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setDuplicando(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!novaDataDuplicar} onClick={() => void confirmarDuplicar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Duplicar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CalendarioPage;
