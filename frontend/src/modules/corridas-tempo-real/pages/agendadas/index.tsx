import React, { useEffect, useMemo, useState } from "react";
import { Calendar, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { corridasAgendadasService, CorridaAgendada, StatusAgendamento } from "../../../../services/corridas-mock.service";
import { CorridasPageHeader, CorridasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const CATEGORIAS = ["Econômico", "Executivo", "SUV", "Táxi", "Moto"];

const STATUS_CFG: Record<StatusAgendamento, { label: string; cls: string }> = {
  AGENDADA: { label: "Agendada", cls: "text-neutral-300 bg-neutral-800 border-neutral-700" },
  CONFIRMADA: { label: "Confirmada", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  EM_EXECUCAO: { label: "Em Execução", cls: "text-[#0055FF] bg-blue-500/10 border-blue-800/40" },
  FINALIZADA: { label: "Finalizada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const STATUS_FILTROS: (StatusAgendamento | "TODOS")[] = ["TODOS", "AGENDADA", "CONFIRMADA", "EM_EXECUCAO", "FINALIZADA", "CANCELADA"];

const CorridasAgendadas: React.FC = () => {
  const rede = useRedeVisao();
  const [agendadas, setAgendadas] = useState<CorridaAgendada[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);

  const [dataFiltro, setDataFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");
  const [statusFiltro, setStatusFiltro] = useState<StatusAgendamento | "TODOS">("TODOS");

  const [form, setForm] = useState({ data: "", hora: "", passageiroId: "", origem: "", destino: "", categoria: CATEGORIAS[0] });

  const carregar = () => {
    setLoading(true);
    Promise.all([
      corridasAgendadasService.list(rede.tenantId),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([ag, p, m]) => { setAgendadas(ag); setPassageiros(p.data); setMotoristas(m.data); }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => {
    return agendadas.filter((a) => {
      if (dataFiltro && a.data !== dataFiltro) return false;
      if (categoriaFiltro !== "Todas" && a.categoria !== categoriaFiltro) return false;
      if (statusFiltro !== "TODOS" && a.status !== statusFiltro) return false;
      return true;
    });
  }, [agendadas, dataFiltro, categoriaFiltro, statusFiltro]);

  const abrirNovo = () => {
    setForm({ data: new Date().toISOString().slice(0, 10), hora: "08:00", passageiroId: passageiros[0]?.id ?? "", origem: "", destino: "", categoria: CATEGORIAS[0] });
    setModalAberto(true);
  };

  const salvar = async () => {
    const passageiro = passageiros.find((p) => p.id === form.passageiroId);
    if (!passageiro || !form.origem.trim() || !form.destino.trim()) return;
    const nova = await corridasAgendadasService.create({
      tenantId: rede.tenantId, data: form.data, hora: form.hora,
      passageiroId: passageiro.id,
      origem: form.origem, destino: form.destino, categoria: form.categoria, status: "AGENDADA",
      motoristaId: null,
    });
    setAgendadas((prev) => [{ ...nova, passageiroNome: passageiro.name, motoristaNome: null }, ...prev]);
    setModalAberto(false);
  };

  const remover = async (id: string) => {
    if (!window.confirm("Cancelar este agendamento?")) return;
    await corridasAgendadasService.update(id, { status: "CANCELADA" });
    setAgendadas((prev) => prev.map((a) => (a.id === id ? { ...a, status: "CANCELADA" } : a)));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader
        title="Corridas Agendadas"
        subtitle="Gerencie as corridas programadas com antecedência."
        back
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Corrida Agendada</button>}
      />
      <CorridasTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
            <input type="date" value={dataFiltro} onChange={(e) => setDataFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="Todas">Todas</option>
              {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-44">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {STATUS_FILTROS.map((s) => <option key={s} value={s}>{s === "TODOS" ? "Todos" : STATUS_CFG[s].label}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Hora</th>
              <th className="px-4 py-3">Passageiro</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Destino</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtradas.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida agendada.</td></tr>
            ) : filtradas.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-300">{new Date(`${a.data}T00:00:00`).toLocaleDateString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.hora}</td>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.passageiroNome}</td>
                <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={a.origem}>{a.origem}</td>
                <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={a.destino}>{a.destino}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.categoria}</td>
                <td className="px-4 py-2.5 align-middle"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[a.status].cls}`}>{STATUS_CFG[a.status].label}</span></td>
                <td className="px-4 py-2.5 align-middle">
                  {(a.status === "AGENDADA" || a.status === "CONFIRMADA") && (
                    <button onClick={() => void remover(a.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-red-500 hover:text-white transition"><Trash2 size={14} /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Calendar size={17} /> Nova Corrida Agendada</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
              <input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Hora</label>
              <input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiro</label>
              <select value={form.passageiroId} onChange={(e) => setForm({ ...form, passageiroId: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {passageiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Origem</label>
              <input value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Destino</label>
              <input value={form.destino} onChange={(e) => setForm({ ...form, destino: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
              <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.passageiroId || !form.origem.trim() || !form.destino.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Agendar Corrida</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CorridasAgendadas;
