import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Flag, PlayCircle, Send, XCircle } from "lucide-react";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarVeiculos, Veiculo, VeiculoCategoria } from "../../../../services/veiculos.service";
import { CorridasPageHeader, CorridasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

type TipoEvento = "SOLICITACAO" | "ACEITE" | "INICIO" | "FINALIZACAO" | "CANCELAMENTO";

interface EventoHistorico {
  id: string;
  corridaId: string;
  tipo: TipoEvento;
  data: string;
  passageiroId: string;
  motoristaId: string | null;
  categoria: VeiculoCategoria | null;
}

const TIPO_CFG: Record<TipoEvento, { label: string; icon: React.ReactNode; cls: string }> = {
  SOLICITACAO: { label: "Solicitação", icon: <Send size={13} />, cls: "text-[#0055FF] bg-blue-500/10 border-blue-800/40" },
  ACEITE: { label: "Aceite", icon: <CheckCircle2 size={13} />, cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  INICIO: { label: "Início da Corrida", icon: <PlayCircle size={13} />, cls: "text-purple-300 bg-purple-500/10 border-purple-800/40" },
  FINALIZACAO: { label: "Finalização", icon: <Flag size={13} />, cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELAMENTO: { label: "Cancelamento", icon: <XCircle size={13} />, cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const CATEGORIA_LABEL: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Executivo", PREMIUM: "Taxi", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};

function extrairEventos(corridas: Corrida[], veiculoPorId: Map<string, Veiculo>): EventoHistorico[] {
  const eventos: EventoHistorico[] = [];
  corridas.forEach((c) => {
    const categoria = c.veiculoId ? veiculoPorId.get(c.veiculoId)?.categoria ?? null : null;
    const base = { corridaId: c.id, passageiroId: c.passageiroId, motoristaId: c.motoristaId, categoria };
    eventos.push({ id: `${c.id}-sol`, tipo: "SOLICITACAO", data: c.createdAt, ...base });
    if (c.aceitoAt) eventos.push({ id: `${c.id}-ace`, tipo: "ACEITE", data: c.aceitoAt, ...base });
    if (c.iniciadoAt) eventos.push({ id: `${c.id}-ini`, tipo: "INICIO", data: c.iniciadoAt, ...base });
    if (c.finalizadoAt) eventos.push({ id: `${c.id}-fin`, tipo: "FINALIZACAO", data: c.finalizadoAt, ...base });
    if (c.canceladoAt) eventos.push({ id: `${c.id}-can`, tipo: "CANCELAMENTO", data: c.canceladoAt, ...base });
  });
  return eventos.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
}

const HistoricoCorridas: React.FC = () => {
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodo, setPeriodo] = useState<"Todos" | "Hoje" | "7 Dias" | "30 Dias">("7 Dias");
  const [passageiroFiltro, setPassageiroFiltro] = useState("TODOS");
  const [motoristaFiltro, setMotoristaFiltro] = useState("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState<VeiculoCategoria | "TODAS">("TODAS");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([c, m, p, v]) => { setCorridas(c.data); setMotoristas(m.data); setPassageiros(p.data); setVeiculos(v.data); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const passageiroPorId = useMemo(() => new Map(passageiros.map((p) => [p.id, p])), [passageiros]);
  const veiculoPorId = useMemo(() => new Map(veiculos.map((v) => [v.id, v])), [veiculos]);

  const eventos = useMemo(() => extrairEventos(corridas, veiculoPorId), [corridas, veiculoPorId]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    return eventos.filter((e) => {
      if (passageiroFiltro !== "TODOS" && e.passageiroId !== passageiroFiltro) return false;
      if (motoristaFiltro !== "TODOS" && e.motoristaId !== motoristaFiltro) return false;
      if (categoriaFiltro !== "TODAS" && e.categoria !== categoriaFiltro) return false;
      if (periodo !== "Todos") {
        const dias = periodo === "Hoje" ? 1 : periodo === "7 Dias" ? 7 : 30;
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(e.data) < limite) return false;
      }
      return true;
    });
  }, [eventos, periodo, passageiroFiltro, motoristaFiltro, categoriaFiltro]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Histórico de Corridas" subtitle="Timeline completa dos eventos das corridas." back />
      <CorridasTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-36">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Período</label>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias"] as const).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-52">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Passageiro</label>
            <select value={passageiroFiltro} onChange={(e) => setPassageiroFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {passageiros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-52">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
            <select value={motoristaFiltro} onChange={(e) => setMotoristaFiltro(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => setCategoriaFiltro(e.target.value as typeof categoriaFiltro)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {(Object.keys(CATEGORIA_LABEL) as VeiculoCategoria[]).map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando histórico...</p>
        ) : filtrados.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">Nenhum evento encontrado para este filtro.</p>
        ) : (
          <ol className="space-y-0">
            {filtrados.slice(0, 200).map((e, idx) => {
              const cfg = TIPO_CFG[e.tipo];
              const passageiro = passageiroPorId.get(e.passageiroId);
              const motorista = e.motoristaId ? motoristaPorId.get(e.motoristaId) : null;
              return (
                <li key={e.id} className="relative flex gap-3 pb-5 pl-1 last:pb-0">
                  {idx < filtrados.length - 1 && <span className="absolute left-[15px] top-6 h-full w-px bg-neutral-800" />}
                  <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${cfg.cls}`}>{cfg.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{cfg.label} <span className="font-normal text-neutral-400">· #{e.corridaId.slice(0, 8).toUpperCase()}</span></p>
                      <span className="text-xs text-neutral-500">{new Date(e.data).toLocaleString("pt-BR")}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-neutral-400">Passageiro: {passageiro?.name ?? "—"} {motorista && `· Motorista: ${motorista.name}`}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

export default HistoricoCorridas;
