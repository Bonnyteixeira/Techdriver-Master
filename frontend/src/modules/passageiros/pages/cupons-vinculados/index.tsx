import React, { useEffect, useMemo, useState } from "react";
import { Plus, Ticket, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { listarCupons, Cupom } from "../../../../services/cupons.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { cuponsVinculadosService, CupomVinculado, StatusCupomVinculado } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const STATUS_CLS: Record<StatusCupomVinculado, string> = {
  DISPONIVEL: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  UTILIZADO: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  EXPIRADO: "text-neutral-400 bg-neutral-800 border-neutral-700",
};

const FILTROS: { value: StatusCupomVinculado | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "DISPONIVEL", label: "Disponível" },
  { value: "UTILIZADO", label: "Utilizado" },
  { value: "EXPIRADO", label: "Expirado" },
];

function formatarValor(cupom: Pick<CupomVinculado, "tipo" | "valor">) {
  return cupom.tipo === "PERCENTUAL" ? `${cupom.valor}%` : `R$ ${cupom.valor.toFixed(2)}`;
}

const CuponsVinculados: React.FC = () => {
  const rede = useRedeVisao();
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [vinculados, setVinculados] = useState<CupomVinculado[]>([]);
  const [passageiroId, setPassageiroId] = useState("");
  const [filtro, setFiltro] = useState<StatusCupomVinculado | "TODOS">("TODOS");
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [cupomEscolhido, setCupomEscolhido] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([listarPassageiros({ tenantId: rede.tenantId, limit: 100 }), listarCupons({ tenantId: rede.tenantId, limit: 100 })])
      .then(([resPass, resCupons]) => {
        setPassageiros(resPass.data);
        setCupons(resCupons.data.filter((c) => c.status === "ATIVO"));
        if (resPass.data.length > 0) setPassageiroId(resPass.data[0].id);
      })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const carregarVinculados = (id: string) => {
    if (!id) { setVinculados([]); return; }
    cuponsVinculadosService.listPorPassageiro(id).then(setVinculados);
  };

  useEffect(() => { carregarVinculados(passageiroId); }, [passageiroId]);

  const filtrados = useMemo(() => filtro === "TODOS" ? vinculados : vinculados.filter((c) => c.status === filtro), [vinculados, filtro]);
  const passageiroAtual = passageiros.find((p) => p.id === passageiroId);

  const adicionarCupom = async () => {
    const cupom = cupons.find((c) => c.id === cupomEscolhido);
    if (!cupom || !passageiroId) return;
    await cuponsVinculadosService.vincular({
      passageiroId, cupomId: cupom.id, codigo: cupom.codigo, tipo: cupom.tipoDesconto, valor: cupom.valorDesconto,
      validade: cupom.validoAte, status: "DISPONIVEL", dataUtilizacao: null,
    });
    carregarVinculados(passageiroId);
    setModalAberto(false);
    setCupomEscolhido("");
  };

  const removerCupom = async (id: string) => {
    if (!window.confirm("Remover este cupom vinculado?")) return;
    await cuponsVinculadosService.remover(id);
    carregarVinculados(passageiroId);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Cupons Vinculados" subtitle="Gerencie os cupons concedidos a cada passageiro." back />
      <PassageirosTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-64">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiro</label>
            <select value={passageiroId} onChange={(e) => setPassageiroId(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
              {loading && <option>Carregando...</option>}
              {passageiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <button onClick={() => setModalAberto(true)} disabled={!passageiroId} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Plus size={16} /> Adicionar Cupom
          </button>
        </div>
      </div>

      <div className="flex flex-nowrap gap-2 overflow-x-auto">
        {FILTROS.map((f) => (
          <button key={f.value} onClick={() => setFiltro(f.value)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${filtro === f.value ? "bg-[#0055FF] text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"}`}>{f.label}</button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Cupom</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Valor</th>
              <th className="px-4 py-3">Validade</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Data Utilização</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {!passageiroId ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum passageiro cadastrado.</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">{passageiroAtual?.name ?? "Este passageiro"} ainda não possui cupons vinculados.</td></tr>
            ) : filtrados.map((c) => (
              <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white"><span className="flex items-center gap-1.5"><Ticket size={13} className="text-neutral-500" /> {c.codigo}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{c.tipo === "PERCENTUAL" ? "Percentual" : "Valor Fixo"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{formatarValor(c)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{c.validade ? new Date(c.validade).toLocaleDateString("pt-BR") : "Sem validade"}</td>
                <td className="px-4 py-2.5 align-middle"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[c.status]}`}>{c.status === "DISPONIVEL" ? "Disponível" : c.status === "UTILIZADO" ? "Utilizado" : "Expirado"}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{c.dataUtilizacao ? new Date(c.dataUtilizacao).toLocaleDateString("pt-BR") : "—"}</td>
                <td className="px-4 py-2.5 align-middle">
                  <button onClick={() => void removerCupom(c.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-red-500 hover:text-white transition"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adicionar Cupom — {passageiroAtual?.name}</DialogTitle></DialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cupom Ativo</label>
            <select value={cupomEscolhido} onChange={(e) => setCupomEscolhido(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
              <option value="">Selecione um cupom</option>
              {cupons.map((c) => <option key={c.id} value={c.id}>{c.codigo} — {formatarValor({ tipo: c.tipoDesconto, valor: c.valorDesconto })}</option>)}
            </select>
            {cupons.length === 0 && <p className="text-xs text-neutral-500">Nenhum cupom ativo cadastrado em Cupons & Promoções.</p>}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!cupomEscolhido} onClick={() => void adicionarCupom()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Vincular Cupom</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CuponsVinculados;
